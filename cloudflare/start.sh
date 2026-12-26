#!/bin/sh
redis-server --daemonize yes --bind 127.0.0.1 --save "" --appendonly no \
  --maxmemory 64mb --maxmemory-policy volatile-lru
exec java -XX:SharedArchiveFile=app.jsa -jar app.jar
