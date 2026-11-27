FROM golang:1.26.11-alpine AS build
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN mkdir /out && CGO_ENABLED=0 go build -mod=readonly -trimpath -o /out/ ./cmd/server ./cmd/db-migrate ./cmd/db-schema-check ./cmd/seed-admin ./cmd/staging-smtp-test ./cmd/email-policy
FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && addgroup -g 10001 app && adduser -D -u 10001 -G app app && mkdir -p /app/private /app/media && chown -R app:app /app
WORKDIR /app
COPY --from=build /out/ /usr/local/bin/
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=4s --start-period=20s CMD wget -q -O /dev/null http://127.0.0.1:8080/ready || exit 1
CMD ["server"]
