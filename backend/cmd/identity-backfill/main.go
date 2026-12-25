package main

import (
	"context"
	"flag"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/identity"
	"os"
	"time"
)

func main() {
	apply := flag.Bool("apply", false, "write canonical identity values after backup and a maintenance window")
	flag.Parse()
	if err := run(*apply); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
func run(apply bool) error {
	db, err := database.NewMySQL(config.Load())
	if err != nil {
		return err
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	count, err := identity.Backfill(ctx, db, apply)
	if err != nil {
		return err
	}
	fmt.Printf("identity_rows=%d applied=%t\n", count, apply)
	return nil
}
