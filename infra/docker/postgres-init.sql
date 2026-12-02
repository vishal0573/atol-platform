-- Runs once when the local Postgres volume is created.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE ROLE atol_ro LOGIN PASSWORD 'atol_dev';
GRANT CONNECT ON DATABASE atol TO atol_ro;
CREATE DATABASE atol_shadow OWNER atol_app;
