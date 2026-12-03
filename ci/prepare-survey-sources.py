"""Fetch the archived photos by verified content hashes."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import sys
import time
from urllib.request import Request, urlopen

manifest=Path(__file__).with_name("survey-sources.json")
output=Path(sys.argv[1])
output.mkdir(parents=True,exist_ok=True)

def fetch(record):
    name,url,digest=record
    target=output/name
    target.parent.mkdir(parents=True,exist_ok=True)
    for attempt in range(3):
        try:
            request=Request(url,headers={"User-Agent":"Vogata research and rendering/1.0 (Wikimedia Commons attribution)"})
            with urlopen(request,timeout=45) as response:
                data=response.read()
            if sha256(data).hexdigest()!=digest:
                raise ValueError(f"{name}: source hash changed")
            target.write_bytes(data)
            return
        except Exception:
            if attempt==2:
                raise
            time.sleep(2**attempt)

with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(fetch,json.loads(manifest.read_text())))
