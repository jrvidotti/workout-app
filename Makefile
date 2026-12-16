.PHONY: dev migrate test app-install app-build app-test check

dev:
	ddcore dev

migrate:
	ddcore migrate

test:
	ddcore test --app workout

app-install:
	pnpm -C apps/workout/client/app install

app-build:
	pnpm -C apps/workout/client/app build

app-test:
	pnpm -C apps/workout/client/app test

check: test app-test app-build
