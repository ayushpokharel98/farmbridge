# RustFS Object Storage

FarmBridge uses [RustFS](https://rustfs.com/) as its local S3-compatible object storage service.

## Intended Future Use

RustFS will store:
- Produce listing images
- Farmer profile pictures
- Farm verification documents
- Cooperative documents
- AI-uploaded images

> No upload APIs or `django-storages` integration are configured in the initial boilerplate.

## Endpoints

| Context | S3 API Endpoint | Web Console |
| --- | --- | --- |
| From other Docker containers (e.g. `backend`) | `http://rustfs:9000` | N/A |
| From the host machine (browser / CLI) | `http://localhost:9000` | `http://localhost:9001` |

Always use the Docker service hostname (`http://rustfs:9000`) for inter-container communication instead of `localhost`.

## Environment Variables

Configured via the root `.env` file (see `.env.example`):

| Variable | Description |
| --- | --- |
| `RUSTFS_ACCESS_KEY` | Admin access key for S3 API and Web Console (required, no hardcoded default) |
| `RUSTFS_SECRET_KEY` | Admin secret key for S3 API and Web Console (required, no hardcoded default) |
| `RUSTFS_S3_ENDPOINT` | Internal S3 endpoint for backend containers (`http://rustfs:9000`) |
| `RUSTFS_CONSOLE_PORT` | Host port mapped to the Web Console (`9001`) |
| `RUSTFS_BUCKET` | Target bucket name (`farmbridge-media`) |

Inside `docker-compose.yml`, the official RustFS container environment variables are also set:

- `RUSTFS_VOLUMES=/data`
- `RUSTFS_ADDRESS=0.0.0.0:9000`
- `RUSTFS_CONSOLE_ADDRESS=0.0.0.0:9001`
- `RUSTFS_CONSOLE_ENABLE=true`
- `RUSTFS_OBS_LOGGER_LEVEL=info`
- `RUSTFS_OBS_LOG_DIRECTORY=/logs`

## Persistent Volumes & Permissions

Object data and logs are stored in Docker named volumes:

- `rustfs_data` mounted at `/data`
- `rustfs_logs` mounted at `/logs`

The official `rustfs/rustfs` image runs as a non-root user (`UID:GID 10001:10001`). If you ever switch from named volumes to a host bind mount, ensure the host directory is owned by `10001:10001`:

```bash
chown -R 10001:10001 /path/to/host/data
```

## Creating the Initial Bucket (`farmbridge-media`)

Buckets in RustFS are **private by default**. Do not attach anonymous/public bucket policies (`"Principal": "*"`).

### Option 1: Web Console

1. Open `http://localhost:9001`.
2. Sign in with `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY` from your `.env` file.
3. Go to **Buckets** and click **Create Bucket**.
4. Enter `farmbridge-media` and click **Create**.
5. Leave the bucket policy unset so it remains private by default.

### Option 2: AWS CLI

Configure credentials matching your `.env` values (region `us-east-1`), then run:

```powershell
aws s3 mb s3://farmbridge-media --endpoint-url http://localhost:9000
```

Or with `s3api`:

```powershell
aws s3api create-bucket --bucket farmbridge-media --endpoint-url http://localhost:9000
```

## Health Checks

- S3 API liveness: `GET http://localhost:9000/health`
- Web Console health: `GET http://localhost:9001/rustfs/console/health`
