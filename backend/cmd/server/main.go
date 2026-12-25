package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/redis/go-redis/v9"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/jobs"
	"lastbite/internal/maildelivery"
	"lastbite/internal/ml"
	"lastbite/internal/ratelimit"
	"lastbite/internal/repository"
	"lastbite/internal/router"
	"lastbite/internal/service"
	"lastbite/internal/storage"
)

func main() {
	cfg := config.Load()
	mode, _, runtimeError := config.Runtime()
	if runtimeError != nil {
		log.Fatal(runtimeError)
	}
	// Validate secrets before connecting to dependencies or starting any goroutine.
	if _, e := config.LoadAuth(); e != nil {
		log.Fatal(e)
	}
	if _, e := config.LoadClaims(); e != nil {
		log.Fatal(e)
	}
	if _, e := config.LoadMarket(); e != nil {
		log.Fatal(e)
	}

	db, err := database.NewMySQL(cfg)
	if err != nil {
		log.Fatalf("database error: %v", err)
	}
	defer db.Close()

	authConfig, err := config.LoadAuth()
	if err != nil {
		log.Fatal(err)
	}
	redisOptions, err := redis.ParseURL(authConfig.RedisURL)
	if err != nil {
		log.Fatal("Redis configuration is invalid")
	}
	redisClient := redis.NewClient(redisOptions)
	testNamespace, namespaceError := config.TestRateNamespace(cfg, redisOptions.Addr, redisOptions.DB, authConfig.Origin)
	if namespaceError != nil {
		log.Fatal(namespaceError)
	}
	defer redisClient.Close()
	pingCtx, pingCancel := context.WithTimeout(context.Background(), 5*time.Second)
	redisErr := redisClient.Ping(pingCtx).Err()
	pingCancel()
	if redisErr != nil {
		log.Fatal("Redis is unavailable; authentication rate limiting cannot start")
	}
	workerCtx, stopWorker := context.WithCancel(context.Background())
	defer stopWorker()
	workerDone := make(chan struct{})
	if mode != "web" {
		outbox, mailError := maildelivery.NewWorkerOutbox(workerCtx, db, authConfig, cfg)
		if mailError != nil {
			log.Fatal("Email delivery configuration rejected; check private operator settings")
		}
		go func() { defer close(workerDone); outbox.Run(workerCtx) }()
	} else {
		close(workerDone)
	}
	marketConfig, err := config.LoadMarket()
	if err != nil {
		log.Fatal(err)
	}
	marketService := service.Market{Repo: repository.Market{DB: db}, Config: marketConfig, EmailKey: authConfig.EmailKey}
	claimConfig, err := config.LoadClaims()
	if err != nil {
		log.Fatal("Pickup configuration is invalid")
	}
	claimServices := []service.Claims{}
	if claimConfig.Ready() {
		claimServices = append(claimServices, service.Claims{Market: marketService, Config: claimConfig})
	}
	jobsDone := make(chan struct{})
	close(jobsDone)
	var jobsStopped <-chan struct{} = jobsDone
	if mode != "web" {
		if jobsStopped, err = jobs.RunPosts(workerCtx, authConfig.RedisURL, marketService, claimServices...); err != nil {
			log.Fatal("Post closing worker could not start")
		}
	}
	mlDone := make(chan struct{})
	close(mlDone)
	var mlStopped <-chan struct{} = mlDone
	if mode != "web" && marketConfig.MLEnabled {
		client, _ := ml.NewHTTPClient(marketConfig.MLAddress, marketConfig.MLToken, 15*time.Second)
		mlStopped, err = jobs.RunML(workerCtx, authConfig.RedisURL, service.ML{Market: marketService, Client: client, Storage: storage.NewDisk(marketConfig)}, "ml")
		if err != nil {
			log.Print("ML worker unavailable; pending records retained")
			mlStopped = mlDone
		}
	}
	var app http.Handler = router.WithAuthentication(db, authConfig, ratelimit.Redis{Client: redisClient, Namespace: testNamespace}, marketConfig)
	if mode == "worker" {
		mux := http.NewServeMux()
		mux.HandleFunc("/live", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
		mux.HandleFunc("/ready", func(w http.ResponseWriter, r *http.Request) {
			ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer cancel()
			if db.PingContext(ctx) != nil || redisClient.Ping(ctx).Err() != nil {
				w.WriteHeader(503)
				return
			}
			w.WriteHeader(200)
		})
		app = mux
	}
	address := ":" + cfg.AppPort
	if os.Getenv("APP_ENV") == "test" {
		address = "127.0.0.1:" + cfg.AppPort
	}
	srv := &http.Server{
		Addr:              address,
		Handler:           app,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 60 * time.Second,
	}

	go func() {
		log.Printf("LastBite backend listening on :%s", cfg.AppPort)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Print("HTTP shutdown deadline reached")
	}
	stopWorker()
	for _, done := range []<-chan struct{}{workerDone, jobsStopped, mlStopped} {
		select {
		case <-done:
		case <-ctx.Done():
			log.Print("Worker shutdown deadline reached")
		}
	}
}
