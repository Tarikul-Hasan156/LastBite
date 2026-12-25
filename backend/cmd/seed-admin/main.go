package main

import (
	"context"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"os"
	"time"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "Admin provisioning failed. Check the private settings and existing account role.")
		os.Exit(1)
	}
}
func run() error {
	cfg, e := config.LoadAuth()
	if e != nil {
		return e
	}
	db, e := database.NewMySQL(config.Load())
	if e != nil {
		return e
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	a := service.Authentication{DBUsers: repository.Users{DB: db}, Config: cfg}
	created, e := a.ProvisionAdmin(ctx, os.Getenv("ADMIN_NAME"), os.Getenv("ADMIN_EMAIL"), os.Getenv("ADMIN_PASSWORD"))
	if e != nil {
		return e
	}
	fmt.Printf("admin_created=%t; verify email before signing in\n", created)
	return nil
}
