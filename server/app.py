from pathlib import Path
import tempfile
import subprocess
import threading
import re
import uuid

from flask import Flask, request, jsonify, send_file, Response
from werkzeug.utils import secure_filename

app = Flask(__name__)

ALLOWED_EXTENSIONS = {"md"}
OUTPUT_FORMATS = {"epub", "azw3", "pdf"}

# { job_id: {"progress": int, "file_path": Path} }
progress_store = {}


@app.after_request
def after_request(response):
    response.headers.add("Access-Control-Allow-Origin", "*")
    response.headers.add("Access-Control-Allow-Headers", "Content-Type")
    response.headers.add("Access-Control-Allow-Headers", "Authorization")
    response.headers.add("Access-Control-Allow-Methods", "GET, POST, OPTIONS, DELETE")
    response.headers.add("Access-Control-Allow-Credentials", "true")
    return response


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def convert_file(job_id, input_path, output_path):
    process = subprocess.Popen(
        [
            "ebook-convert",
            input_path,
            output_path,
            "--level1-toc=//h1",
            "--level2-toc=//h2",
            "--level3-toc=//h3",
            "--markdown-extensions=extra",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        universal_newlines=True,
    )

    for line in process.stdout:
        match = re.search(r"(\d+)%", line)
        if match:
            progress_store[job_id]["progress"] = int(match.group(1))

    process.wait()

    if process.returncode != 0:
        raise Exception("Conversion failed")

    progress_store[job_id]["progress"] = 100


@app.route("/convert", methods=["POST"])
def convert():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Invalid file type"}), 400

    output_format = request.form.get("format", "").lower()
    if output_format not in OUTPUT_FORMATS:
        return jsonify({"error": "Invalid format"}), 400

    filename = secure_filename(file.filename)
    job_id = str(uuid.uuid4())

    out_dir = Path("./out")
    out_dir.mkdir(parents=True, exist_ok=True)
    tmpdir = tempfile.mkdtemp(dir=out_dir)
    tmpdir_path = Path(tmpdir)
    input_path = tmpdir_path / filename
    file.save(input_path)

    output_filename = Path(filename).stem + f".{output_format}"
    output_path = tmpdir_path / output_filename

    progress_store[job_id] = {"progress": 0, "file_path": output_path}

    # Start conversion in a separate thread
    threading.Thread(
        target=convert_file, args=(job_id, input_path, output_path), daemon=True
    ).start()

    return jsonify({"job_id": job_id})


@app.route("/progress/<job_id>")
def progress(job_id):
    def generate():
        last_progress = -1
        while True:
            progress = progress_store.get(job_id, {}).get("progress", 0)
            if progress != last_progress:
                yield f"data: {progress}\n\n"
                last_progress = progress
            if progress >= 100:
                break

    return Response(generate(), mimetype="text/event-stream")


@app.route("/download/<job_id>")
def download(job_id):
    file_path = progress_store.get(job_id, {}).get("file_path")
    if file_path and Path(file_path).exists():
        return send_file(file_path, as_attachment=True, download_name=file_path.name)
    return jsonify({"error": "File not ready"}), 404


if __name__ == "__main__":
    app.run(debug=True, threaded=True)
