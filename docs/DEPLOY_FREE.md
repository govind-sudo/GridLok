# GridLok Zero-Cost Deployment Guide (Single x86 VM + Atlas M0)

Target spec: **1 x86_64 VM (4 vCPU, 8 GB RAM, Ubuntu 22.04 LTS)** + **MongoDB Atlas M0 (512 MB free)** + **Brevo/Resend free email tier** + **Backblaze B2 / Cloudflare R2 (10 GB free) backups** + **Caddy automatic HTTPS**.

---

## Option 1: GitHub Student Pack / Free-Credit x86 VM (DigitalOcean / Azure / Vultr)

### 1. Provision & Secure VM
1. Create an **Ubuntu 22.04 x86_64** VM with **4 vCPU / 8 GB RAM** (`s-4vcpu-8gb` on DO, or `B4ms`/equivalent).
2. Point your domain DNS `A` record (`gridlok.yourdomain.com`) to the VM's public IPv4.
3. Configure UFW firewall (ports `22`, `80`, `443` only — Judge0 stays internal inside Docker bridge network):
   ```bash
   sudo ufw default deny incoming
   sudo ufw default allow outgoing
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw --force enable
   ```

### 2. Add 4 GB Swap (Memory Safety Under 8 GB Peak)
```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee -a /etc/sysctl.conf && sudo sysctl -p
```

### 3. Enable cgroup v1 for Judge0 Sandbox (Ubuntu 22.04 Fix)
Judge0 `1.13.1` relies on `isolate`, which requires **cgroup v1** on Ubuntu 22.04+ (Ubuntu 22.04 defaults to unified cgroup v2):
```bash
sudo sed -i 's/GRUB_CMDLINE_LINUX="\(.*\)"/GRUB_CMDLINE_LINUX="\1 systemd.unified_cgroup_hierarchy=0"/' /etc/default/grub
sudo update-grub
sudo reboot
```
Verify after reboot:
```bash
stat -fc %T /sys/fs/cgroup/
# Expected output: tmpfs   (NOT cgroup2fs)
```

### 4. Install Docker Engine + Compose Plugin
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
newgrp docker
```

### 5. Clone Repo & Configure Environment
```bash
sudo mkdir -p /opt/gridlok && sudo chown "$USER":"$USER" /opt/gridlok
git clone <YOUR_REPO_URL> /opt/gridlok && cd /opt/gridlok
cp server/.env.example server/.env.production
```
Edit `server/.env.production` (using free MongoDB Atlas M0 URI):
```env
PORT=5000
NODE_ENV=production
DOMAIN=gridlok.yourdomain.com
CLIENT_URL=https://gridlok.yourdomain.com
CROSS_SUBDOMAIN_AUTH=false
INSTANCE_COUNT=1

MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/gridlok?retryWrites=true&w=majority
MONGO_MAX_POOL_SIZE=8
ATLAS_QUOTA_MB=512

JWT_SECRET=<openssl rand -hex 32>
JWT_REFRESH_SECRET=<openssl rand -hex 32>
REDIS_URL=redis://redis:6379
JUDGE0_API_URL=http://judge0-server:2358
JUDGE_QUEUE_CONCURRENCY=3

EMAIL_PROVIDER=brevo_or_resend # set 'smtp' for Brevo or 'resend' for Resend
EMAIL_FROM=GridLok <noreply@gridlok.yourdomain.com>
ADMIN_EMAILS=you@yourdomain.com
REQUIRE_EMAIL_VERIFICATION=true
```
Also copy `judge0.conf` next to `docker-compose.single-vm.yml` ensuring `POSTGRES_PASSWORD` and `REDIS_PASSWORD` match `.env` / compose environment variables.

### 6. Start Stack, Seed 120 Problems & Create Admin
```bash
DOMAIN=gridlok.yourdomain.com ADMIN_EMAIL=you@yourdomain.com \
  docker compose -f docker-compose.single-vm.yml up -d --build
```
Wait for `/ready` and seed problems + verify indexes:
```bash
docker compose -f docker-compose.single-vm.yml exec api npm run seed
docker compose -f docker-compose.single-vm.yml exec api node scripts/verifyIndexes.js
```
Promote your admin account (sign up via UI or verify via Mongo/Admin):
```bash
# In MongoDB Atlas Data Explorer or mongosh:
db.users.updateOne({ email: "you@yourdomain.com" }, { $set: { role: "admin", emailVerified: true } })
```

### 7. Smoke Test
```bash
curl -fsS https://gridlok.yourdomain.com/health
curl -fsS https://gridlok.yourdomain.com/ready
```
Then log in, visit `/admin` → **Reports & Ops**, click **Send Test Email**, run a Practice problem in JS/Python/C++/Java, and run a free Bot Match!

---

## Option 2: Home Server + Cloudflare Tunnel (Zero Open Ports)

If hosting on a spare Linux machine at home without opening router ports `80`/`443`:
1. Install `cloudflared` on the host.
2. In `docker-compose.single-vm.yml`, set `DOMAIN=:80` (Caddy listens HTTP on `127.0.0.1:80`; Cloudflare terminates TLS at the edge):
   ```bash
   DOMAIN=:80 docker compose -f docker-compose.single-vm.yml up -d --build
   ```
3. Point your Cloudflare Tunnel ingress rule to `http://127.0.0.1:80` (WebSockets work automatically over Cloudflare Tunnel).
4. Set `COOKIE_SECURE=true` and `CLIENT_URL=https://gridlok.yourdomain.com` in `server/.env.production` so `httpOnly` + CSRF cookies stay `Secure` behind Cloudflare's TLS termination!

---

## ⚠️ Warning: Oracle Cloud Free Tier ARM64 (`A1.Flex`)
Before deploying on Oracle Cloud **ARM64 (Ampere)** instead of x86_64:
- Official `judge0/judge0:1.13.1` Docker images are published primarily for **`linux/amd64` (x86_64)**, and Judge0's C/C++/Isolate binaries use x86 syscall sandboxing (`seccomp`).
- Running `linux/amd64` Judge0 via QEMU binfmt emulation on ARM64 is extremely slow and breaks `isolate` ptrace/cgroup guarantees.
- If using ARM64, you **must** either compile Judge0 + `isolate` natively for `arm64` first or host Judge0 on a separate x86_64 node. For zero-hassle setup, stick to **x86_64**.

---

## Nightly Zero-Cost Backups (Backblaze B2 / Cloudflare R2 via `rclone`)
1. Configure `rclone config` with remote `b2` (Backblaze B2 gives 10 GB free) or `r2` (Cloudflare R2 gives 10 GB free):
   ```bash
   rclone config
   ```
2. Add daily 02:30 UTC cron job:
   ```cron
   30 2 * * * MONGO_URI="mongodb+srv://..." RCLONE_REMOTE="b2:gridlok-backups" /opt/gridlok/scripts/backup-rclone.sh >> /var/log/gridlok-backup.log 2>&1
   ```
3. Periodically run restore verification:
   ```bash
   RCLONE_REMOTE="b2:gridlok-backups" /opt/gridlok/scripts/test-restore-rclone.sh
   ```
