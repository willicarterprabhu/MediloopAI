import sys
import os
from pathlib import Path
from dotenv import load_dotenv

# Load both possible .env files
load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

raw_key = os.getenv("OPENROUTER_API_KEY") or os.getenv("open_router_API_key") or ""
key = raw_key.strip().strip('"').strip("'").strip()

print(f"Key length: {len(key)}")
print(f"Key starts with 'sk-': {key.startswith('sk-')}")
print(f"Key prefix: {key[:20]}...")

if len(key) < 40:
    print("ERROR: API key appears too short or missing!")
    sys.exit(1)
else:
    print("OK: API key appears valid.")
