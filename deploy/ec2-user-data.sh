#!/bin/bash
# User data script para Amazon Linux 2023 (EC2)
# Instala Docker + Docker Compose plugin y deja el servicio listo para desplegar la app.
set -euxo pipefail

dnf update -y
dnf install -y docker git

systemctl enable docker
systemctl start docker
usermod -aG docker ec2-user

# Plugin de Docker Compose (v2, como plugin de la CLI de docker)
mkdir -p /usr/local/lib/docker/cli-plugins
curl -SL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Directorio de la app; sube tu código aquí (git clone, scp, CodeDeploy, etc.)
mkdir -p /opt/aws-cp-quiz
chown ec2-user:ec2-user /opt/aws-cp-quiz
