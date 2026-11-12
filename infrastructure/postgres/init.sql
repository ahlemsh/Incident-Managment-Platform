-- =============================================================================
-- Smart City Platform - PostgreSQL Initialization
-- Single database: smartcity_db
-- Creates all service schemas so each microservice owns its namespace
-- =============================================================================

-- Create schemas (one per microservice)
CREATE SCHEMA IF NOT EXISTS users;
CREATE SCHEMA IF NOT EXISTS incidents;
CREATE SCHEMA IF NOT EXISTS duplicates;
CREATE SCHEMA IF NOT EXISTS prioritization;
CREATE SCHEMA IF NOT EXISTS assignments;
CREATE SCHEMA IF NOT EXISTS notifications;
CREATE SCHEMA IF NOT EXISTS technicians;

-- Grants omis en dev local (le owner du schema a déjà tous les droits).
-- En production Docker, le rôle 'postgres' est créé automatiquement.
