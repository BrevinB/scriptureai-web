#!/bin/bash

# ScriptureAI-Web Development Script
# Starts both the Cloudflare tunnel and Next.js dev server

# Start cloudflare tunnel in background
cloudflared tunnel run scriptureai-dev &
TUNNEL_PID=$!

# Cleanup tunnel on exit
trap "kill $TUNNEL_PID 2>/dev/null" EXIT

# Start Next.js
npm run dev
