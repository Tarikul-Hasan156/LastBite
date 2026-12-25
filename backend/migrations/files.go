// Package migrations embeds the reviewed SQL files without changing their history.
package migrations

import "embed"

//go:embed *.sql
var Files embed.FS
