# Arquitectura Tricapa en VirtualBox — Documentación del Proceso

Este documento registra el proceso completo para desplegar una arquitectura de tres capas (Base de Datos, Backend, Frontend) sobre máquinas virtuales Ubuntu en VirtualBox, con acceso SSH desde la PC física mediante reenvío de puertos (NAT).

---

## 1. Arquitectura General

```
PC Física
    │
    ├─ Puerto 2221 ──► VM1 (Base de Datos - MariaDB)   10.0.2.15
    ├─ Puerto 2222 ──► VM2 (Backend - Node.js)          10.0.2.16
    ├─ Puerto 2223 ──► VM3 (Frontend - Apache)          10.0.2.17
    ├─ Puerto 3454 ──► VM2 (API Backend)                10.0.2.16:3454
    └─ Puerto 8080 ──► VM3 (Servidor Web)               10.0.2.17:8080
```

El flujo de datos es:

```
Navegador (PC Física) → Apache (VM3) → Node.js (VM2) → MariaDB (VM1)
```

---

## 2. Configuración de Red en VirtualBox

Para cada VM, configurar el adaptador en modo **Red NAT** y agregar las siguientes reglas de **Reenvío de Puertos**:

| Nombre        | Protocolo | Puerto Anfitrión | IP Invitado | Puerto Invitado |
|---------------|-----------|------------------|-------------|-----------------|
| SSH VM1       | TCP       | 2221             | 10.0.2.15   | 22              |
| SSH VM2       | TCP       | 2222             | 10.0.2.16   | 22              |
| SSH VM3       | TCP       | 2223             | 10.0.2.17   | 22              |
| BACKEND (VM2) | TCP       | 3454             | 10.0.2.16   | 3454            |
| FRONTEND (VM3)| TCP       | 8080             | 10.0.2.17   | 8080            |

---

## 3. Configuración Inicial de Cada VM

### 3.1. Instalación del servidor SSH

Ejecutar en cada VM:

```bash
sudo apt update
sudo apt install openssh-server -y
sudo systemctl enable ssh
sudo systemctl start ssh
```

### 3.2. Verificación del servicio

```bash
sudo systemctl status ssh
```

### 3.3. Configuración de IP estática (Netplan)

Editar el archivo en `/etc/netplan/` (generalmente `01-netcfg.yaml`):

```yaml
network:
  version: 2
  ethernets:
    enp0s3:
      dhcp4: no
      addresses: [10.0.2.15/24]   # Cambiar según la VM
      gateway4: 10.0.2.1
      nameservers:
        addresses: [8.8.8.8, 8.8.4.4]
```

Aplicar los cambios:

```bash
sudo netplan apply
```

Las IPs correspondientes son:
- VM1: `10.0.2.15`
- VM2: `10.0.2.16`
- VM3: `10.0.2.17`

---

## 4. Conexión SSH desde la PC Física

Para evitar conflictos con llaves SSH preexistentes y forzar autenticación por contraseña:

```bash
ssh -v usuario@localhost -p [PUERTO] -o PreferredAuthentications=password -o PubkeyAuthentication=no
```

Ejemplos:

```bash
ssh matiag@localhost -p 2221   # VM1 - Base de Datos
ssh matiag@localhost -p 2222   # VM2 - Backend
ssh matiag@localhost -p 2223   # VM3 - Frontend
```

---

## 5. Resolución de Problemas SSH

### Connection Refused
El servicio SSH no está corriendo o el port forward no está aplicado.

```bash
sudo systemctl status ssh
sudo systemctl start ssh
```

Verificar también que la VM tenga una IP `10.0.2.x` asignada:

```bash
ip a
```

### Permission Denied
El servidor rechaza la autenticación por contraseña. Verificar en `/etc/ssh/sshd_config`:

```
PasswordAuthentication yes
```

Reiniciar el servicio:

```bash
sudo systemctl restart ssh
```

### Conexión colgada (espera indefinida)
El firewall de la VM está bloqueando el puerto. Desactivar temporalmente para probar:

```bash
sudo ufw disable
```

Si el problema persiste, verificar qué interfaz usa SSH:

```bash
sudo ss -tlnp | grep ssh
```

Debe mostrar `0.0.0.0:22`, no `127.0.0.1:22`.

### WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED
Al clonar VMs, las llaves SSH se duplican. Limpiar la llave antigua:

```bash
ssh-keygen -f "/home/usuario/.ssh/known_hosts" -R "[localhost]:2221"
```

---

## 6. VM1 — Base de Datos (MariaDB)

### 6.1. Verificar el puerto de escucha

```bash
sudo ss -tlnp | grep mariadb
```

Por defecto escucha en el puerto **3306**.

### 6.2. Habilitar conexiones remotas

Editar `/etc/mysql/mariadb.conf.d/50-server.cnf`:

```
bind-address = 0.0.0.0
```

Reiniciar el servicio:

```bash
sudo systemctl restart mariadb
```

### 6.3. Crear usuario remoto

```sql
CREATE USER 'usuario_consulta'@'%' IDENTIFIED BY 'password';
GRANT ALL PRIVILEGES ON registro_alumnos.* TO 'usuario_consulta'@'%';
FLUSH PRIVILEGES;
```

El comodín `%` permite conexiones desde cualquier IP. Para mayor seguridad, reemplazarlo por la IP específica del backend (`10.0.2.16`).

### 6.4. Verificar usuarios existentes

```sql
SELECT User, Host FROM mysql.user;
```

---

## 7. VM2 — Backend (Node.js + Express)

### 7.1. Código del servidor (`index.js`)

```javascript
import express from "express";
import mysql from "mysql2/promise";
import cors from "cors";

const app = express();
const PORT = 3454;
const HOST = "0.0.0.0";

// Middlewares
app.use(cors());
app.use(express.json());

// Conexión a la base de datos
const conexion = await mysql.createConnection({
    host: "10.0.2.15",
    user: "usuario_consulta",
    password: "password",
    database: "registro_alumnos"
});

// Rutas
app.post("/grabaAlumnos", async (req, res) => {
    const { apellidos, nombres, dni } = req.body;
    try {
        await conexion.execute(
            "INSERT INTO alumnos (apellidos, nombres, dni) VALUES (?, ?, ?)",
            [apellidos, nombres, dni]
        );
        return res.json(1);
    } catch (error) {
        return res.json(0);
    }
});

app.get("/consultarAlumnos", async (req, res) => {
    const [filas] = await conexion.execute(
        "SELECT apellidos, nombres, dni FROM alumnos ORDER BY apellidos, nombres"
    );
    return res.json(filas);
});

// Inicio del servidor
app.listen(PORT, HOST, () => {
    console.log(`Servidor corriendo en http://${HOST}:${PORT}`);
});
```

**Notas:**
- `HOST = "0.0.0.0"` permite recibir conexiones desde cualquier interfaz.
- `cors()` es obligatorio para que el navegador acepte las respuestas del backend.

### 7.2. Levantar el servidor

```bash
npm run dev
```

### 7.3. Verificar que el backend esté escuchando

```bash
sudo ss -tlnp | grep 3454
```

Debe mostrar `0.0.0.0:3454`.

---

## 8. VM3 — Frontend (Apache)

### 8.1. Cambiar el puerto de Apache a 8080

Editar `/etc/apache2/ports.conf`:

```
Listen 8080
```

Editar `/etc/apache2/sites-available/000-default.conf`:

```
<VirtualHost *:8080>
```

Reiniciar Apache:

```bash
sudo systemctl restart apache2
```

### 8.2. Verificar que Apache escucha en 8080

```bash
sudo ss -tlnp | grep apache2
```

### 8.3. Estructura del proyecto

Ubicación: `/var/www/html/front_registro/`

```
front_registro/
├── index.html
└── fetch.js
```

### 8.4. `index.html`

```html
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Sistema de Registro</title>
</head>
<body>
    <h2>Cargar Alumno</h2>
    <div>
        <input type="text" id="apellidos" placeholder="Apellidos">
        <input type="text" id="nombres" placeholder="Nombres">
        <input type="text" id="dni" placeholder="DNI">
        <button id="btnGrabar">Guardar</button>
    </div>
    <hr>
    <h2>Lista de Alumnos</h2>
    <button id="btnConsultar">Cargar Lista</button>
    <ul id="listaAlumnos"></ul>

    <script src="fetch.js"></script>
</body>
</html>
```

### 8.5. `fetch.js`

```javascript
const BACKEND_URL = "http://localhost:3454";

document.getElementById('btnGrabar').addEventListener('click', async () => {
    const data = {
        apellidos: document.getElementById('apellidos').value,
        nombres: document.getElementById('nombres').value,
        dni: document.getElementById('dni').value
    };
    try {
        const response = await fetch(`${BACKEND_URL}/grabaAlumnos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const resultado = await response.json();
        alert(resultado === 1 ? "Alumno guardado con éxito" : "Error al guardar");
    } catch (error) {
        console.error("Error:", error);
        alert("No se pudo conectar con el servidor backend");
    }
});

document.getElementById('btnConsultar').addEventListener('click', async () => {
    try {
        const response = await fetch(`${BACKEND_URL}/consultarAlumnos`);
        const alumnos = await response.json();
        const lista = document.getElementById('listaAlumnos');
        lista.innerHTML = "";
        alumnos.forEach(a => {
            const li = document.createElement('li');
            li.textContent = `${a.apellidos}, ${a.nombres} - DNI: ${a.dni}`;
            lista.appendChild(li);
        });
    } catch (error) {
        console.error("Error:", error);
        alert("Error al cargar la lista");
    }
});
```

**Importante:** `BACKEND_URL` debe apuntar a `localhost:3454` (no a la IP interna `10.0.2.16`) porque el JavaScript lo ejecuta el navegador en la PC física, y desde ahí la IP `10.0.2.x` no es alcanzable. El port forward de VirtualBox se encarga de redirigir `localhost:3454` hacia la VM2.

---

## 9. Acceso Final desde la PC Física

```
http://localhost:8080/front_registro/index.html
```

O usando la IP real de la PC física:

```
http://<IP_PC_FISICA>:8080/front_registro/index.html
```

---

## 10. Secuencia de Arranque

El orden es crítico:

1. Encender VM1 y verificar que MariaDB esté activo: `sudo systemctl status mariadb`
2. Encender VM2 y levantar el backend: `npm run dev`
3. Encender VM3 y verificar que Apache esté activo: `sudo systemctl status apache2`

---

## 11. Clonación de VMs

Al clonar una VM para crear las otras capas:

1. Cambiar el hostname: `sudo hostnamectl set-hostname <nuevo-nombre>`
2. Editar `/etc/netplan/*.yaml` con la IP estática correspondiente
3. Aplicar: `sudo netplan apply`
4. Crear nueva regla de port forward en VirtualBox con el puerto SSH correspondiente
5. Limpiar llaves SSH antiguas en la PC física si aparece el error `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED`
