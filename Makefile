SHELL := /bin/bash
.DELETE_ON_ERROR:
.DEFAULT_GOAL := all
PYTHON ?= python3
NEXC := nexc $(wildcard core/*.mjs profiles/*.mjs tools/*.mjs nexlib/*.nex)

.PHONY: all test test-host sdk check-sdk refresh-sdk test-sdk clean
all: build/fib.wasm build/fib.c build/fib.o build/lens.elf

build:
	mkdir -p $@

build/fib.%: examples/fib.nex $(NEXC) | build
	./nexc $< -o $@

build/lens.elf: examples/lens.nex $(NEXC) | build
	./nexc $< -o $@

test-host: all
	node --test --test-concurrency=1 tests/*.mjs

test: test-host test-sdk

refresh-sdk:
	$(PYTHON) tools/sdk.py refresh

check-sdk:
	$(PYTHON) tools/sdk.py check

sdk: | build
	$(PYTHON) tools/sdk.py pack

test-sdk: sdk
	$(PYTHON) tests/sdk.py

clean:
	rm -f build/fib.{wasm,c,o} build/lens.elf build/nex-sdk.zip
