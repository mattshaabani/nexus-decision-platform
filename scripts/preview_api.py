"""Run an ephemeral synthetic API for the local browser walkthrough."""

import os
import pickle
import shutil
import tempfile
from contextlib import chdir
from pathlib import Path

import uvicorn

from nexus.domain.scorecard import fit_scorecard
from run_scorecard_experiment import make_synthetic

ROOT = Path(__file__).resolve().parents[1]


def main():
    os.environ.update(
        NEXUS_AUTH_MODE="development",
        NEXUS_DEV_TENANT_ID="preview",
        NEXUS_DEV_SCOPES="*",
        NEXUS_BROWSER_ORIGINS="http://127.0.0.1:5173",
        NEXUS_RETRIEVER_BACKEND="keyword",
        NEXUS_LLM_API_KEY="",
        NEXUS_LLM_SCOPE="guide-only",
        NEXUS_ENV="development",
    )
    with tempfile.TemporaryDirectory() as tmp, chdir(tmp):
        for folder in ("applicant", "policy"):
            shutil.copytree(ROOT / "data" / folder, Path("data") / folder)
        Path("config").mkdir()
        shutil.copyfile(ROOT / "config/policy_v1.yaml", "config/policy_v1.yaml")
        from nexus.entrypoints import api

        model = fit_scorecard(make_synthetic(), "default", ["income", "age", "utilisation"])
        api.SCORECARD_PATH.write_bytes(pickle.dumps(model))
        print("Synthetic preview only. Unpromoted model and temporary records.", flush=True)
        uvicorn.run(api.app, host="127.0.0.1", port=8000, access_log=False)


if __name__ == "__main__":
    main()
