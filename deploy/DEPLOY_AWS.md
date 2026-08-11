# Desplegar en AWS (acceso público desde internet)

Esta guía usa la ruta más simple y directa: una instancia **EC2** que corre exactamente
el mismo `docker-compose.yml` que usas en local. Es apropiada para un proyecto de
estudio/portafolio. Al final se listan alternativas más "productivas" (ECS/ALB/HTTPS).

## Opción recomendada: EC2 + Docker Compose

### 1. Lanzar la instancia

1. Consola AWS → **EC2** → **Launch instance**.
2. AMI: **Amazon Linux 2023**.
3. Tipo de instancia: `t3.micro` (o `t2.micro`, elegible para Free Tier).
4. Par de claves: crea uno nuevo o usa uno existente (lo necesitas para SSH).
5. **Network settings**:
   - Crea un Security Group nuevo que permita:
     - SSH (puerto 22) — solo desde tu IP (`My IP`), no `0.0.0.0/0`.
     - HTTP (puerto 80) — desde `0.0.0.0/0` (y `::/0` si usas IPv6) para acceso público.
6. **Advanced details → User data**: pega el contenido de `deploy/ec2-user-data.sh`
   (instala Docker y el plugin de Docker Compose automáticamente al arrancar).
7. Lanza la instancia.

### 2. Asignar una IP fija (opcional pero recomendado)

Asocia una **Elastic IP** a la instancia para que la URL pública no cambie si la
reinicias. EC2 → Elastic IPs → Allocate → Associate.

### 3. Subir el código

Desde tu equipo local, con SSH ya configurado:

```bash
scp -i tu-clave.pem -r /home/kuroro/testAWS-docker ec2-user@<IP-PUBLICA>:/opt/aws-cp-quiz
```

O, si prefieres, sube el proyecto a un repositorio Git (GitHub, CodeCommit, etc.) y
haz `git clone` directamente en la instancia:

```bash
ssh -i tu-clave.pem ec2-user@<IP-PUBLICA>
git clone <url-del-repo> /opt/aws-cp-quiz
```

### 4. Levantar la aplicación

```bash
ssh -i tu-clave.pem ec2-user@<IP-PUBLICA>
cd /opt/aws-cp-quiz
sudo docker compose up -d --build
```

La app quedará escuchando en el puerto **80** de la instancia (definido en
`docker-compose.yml` vía `HOST_PORT`, o cámbialo con un archivo `.env`:
`HOST_PORT=80`).

### 5. Verificar acceso público

Abre `http://<IP-PUBLICA>` (o `http://<Elastic-IP>`) desde cualquier navegador con
internet. Deberías ver el simulador de examen.

### 6. Actualizar la app después de cambios

```bash
cd /opt/aws-cp-quiz
git pull   # o vuelve a subir los archivos por scp
sudo docker compose up -d --build
```

## Seguridad mínima recomendada

- No dejes el puerto 22 abierto a `0.0.0.0/0`; restringe SSH a tu IP.
- Usa un usuario IAM con permisos limitados para gestionar la instancia, no el
  usuario raíz de la cuenta.
- Considera poner un dominio propio con **Route 53** y HTTPS gratuito vía
  **AWS Certificate Manager (ACM)** + un **Application Load Balancer** delante
  de la instancia (ver "Alternativas" abajo) en vez de exponer HTTP plano.

## Alternativas más robustas (para cuando quieras ir más allá)

- **ALB + ACM (HTTPS) + Auto Scaling Group**: el ALB termina TLS con un
  certificado gratuito de ACM y reenvía tráfico HTTP a una o más instancias EC2
  en un Auto Scaling Group, dando alta disponibilidad real entre AZs.
- **Amazon ECS Fargate**: sube las imágenes de `backend` y `nginx` a
  **Amazon ECR** y despliega dos servicios ECS (o combina nginx+estáticos en
  un único servicio con S3+CloudFront para el frontend). Sin servidores que
  administrar.
- **S3 + CloudFront para el frontend, y el backend en Lambda + API Gateway**:
  opción "serverless" que reduce aún más el costo y el mantenimiento,
  reescribiendo `server.js` como funciones Lambda detrás de API Gateway.

Cualquiera de estas rutas reutiliza las mismas imágenes/Dockerfiles de este
proyecto; solo cambia dónde y cómo se ejecutan.
