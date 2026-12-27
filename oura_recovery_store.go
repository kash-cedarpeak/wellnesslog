package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
)

// Use a private durable volume with its own failure domain. Only the live
// version of each key may exist. Never include the directory in snapshots.
type recoveryDirectory string

func recoveryStore() (recoveryKeys, error) {
	dir := os.Getenv("OURA_RECOVERY_KEY_DIR")
	if dir == "" {
		return nil, nil
	}
	info, err := os.Lstat(dir)
	if err != nil || !filepath.IsAbs(dir) || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return nil, errRecovery
	}
	return recoveryDirectory(dir), nil
}

func (d recoveryDirectory) path(id string) (string, error) {
	b, err := base64.RawURLEncoding.DecodeString(id)
	if err != nil || len(b) != 32 || base64.RawURLEncoding.EncodeToString(b) != id {
		return "", errRecovery
	}
	return filepath.Join(string(d), id), nil
}

func (d recoveryDirectory) sync() error {
	dir, err := os.Open(string(d))
	if err != nil {
		return errRecovery
	}
	defer dir.Close()
	return dir.Sync()
}

func (d recoveryDirectory) create(_ context.Context) (string, []byte, error) {
	id := random()
	path, err := d.path(id)
	if err != nil {
		return "", nil, err
	}
	key := make([]byte, 32)
	if _, err = rand.Read(key); err != nil {
		return "", nil, err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	if err != nil {
		return "", nil, errRecovery
	}
	if _, err = f.Write(key); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil || closeErr != nil || d.sync() != nil {
		return "", nil, errRecovery
	}
	return id, key, nil
}

func (d recoveryDirectory) get(_ context.Context, id string) ([]byte, error) {
	path, err := d.path(id)
	if err != nil {
		return nil, err
	}
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 {
		return nil, errRecovery
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, errRecovery
	}
	if string(data) == "erased" {
		return nil, errErased
	}
	if len(data) != 32 {
		return nil, errRecovery
	}
	return data, nil
}

func (d recoveryDirectory) destroy(ctx context.Context, id string) error {
	_, err := d.get(ctx, id)
	if errors.Is(err, errErased) {
		return d.sync()
	}
	if err != nil {
		return err
	}
	path, _ := d.path(id)
	// Replace the only key with an explicit tombstone. Absence or a failed
	// mount is an error, never evidence of a completed erasure.
	f, err := os.CreateTemp(string(d), ".retire-")
	if err != nil {
		return errRecovery
	}
	defer os.Remove(f.Name())
	if _, err = f.WriteString("erased"); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil || closeErr != nil || os.Rename(f.Name(), path) != nil {
		return errRecovery
	}
	return d.sync()
}
