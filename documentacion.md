# Documentacion del Trabajo Practico - Arquitectura en Capas con VirtualBox

## Infraestructura de Red

Se utilizaron tres maquinas virtuales en VirtualBox configuradas en red NAT con las siguientes IPs estaticas:

| Maquina | Rol | IP |
|---|---|---|
| VM1 | Base de Datos (MariaDB) | 10.0.2.15 |
| VM2 | Backend (Node.js) | 10.0.2.16 |
| VM3 | Frontend (Apache) | 10.0.2.17 |

El acceso SSH a cada VM se realiza mediante reenvio de puertos configurado en VirtualBox:

| Puerto local | Destino |
|---|---|
| localhost:2221 | VM1 puerto 22 |
| localhost:2222 | VM2 puerto 22 |
| localhost:2223 | VM3 puerto 22 |
---
## Reglas aplicadas a las maquinas virtuales
**VM 2 - BACKEND**: Se aplicó la siguiente regla: puerto anfitrion: 3454, IP: 10.0.2.16  
**VM 3 - FRONTEND**: Se aplicó la siguiente regla: puerto anfitrion: 8080, IP: 10.0.2.17  
## VM1 - Servidor de Base de Datos

### Instalacion

Se instalo MariaDB en la VM1.

### Configuracion de acceso remoto

Se modifico el archivo de configuracion para permitir conexiones desde cualquier IP:

```
bind-address = 0.0.0.0
```

### Creacion de la base de datos y tabla

```sql
CREATE TABLE alumnos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    apellidos VARCHAR(100),
    nombres VARCHAR(100),
    dni VARCHAR(20) UNIQUE
);
```

El campo `dni` se definio como `UNIQUE` para que la base de datos rechace automaticamente DNIs duplicados.

### Creacion del usuario remoto

```sql
CREATE USER 'usuario_consulta'@'%' IDENTIFIED BY 'password';
GRANT ALL PRIVILEGES ON nombre_base.* TO 'usuario_consulta'@'%';
FLUSH PRIVILEGES;
```

---

## VM2 - Servidor Backend

### Instalacion de Node.js y dependencias

```bash
npm init -y
npm install express mysql2
```

Se agrego `"type": "module"` en el `package.json` para utilizar el estandar ECMAScript de modulos.

### Codigo del servidor (index.js)

El backend escucha en el puerto 3454 y expone dos endpoints:

- `POST /grabaAlumnos`: recibe apellidos, nombres y dni. Intenta insertarlos en la base de datos. Retorna `1` si el insert fue exitoso o `0` si el DNI ya existe.
- `GET /consultarAlumnos`: consulta todos los alumnos ordenados por apellidos y nombres, y los devuelve como JSON.

La conexion a la base de datos apunta a VM1 (10.0.2.15) usando el driver `mysql2`.

```javascript
import express from "express";
import mysql from "mysql2/promise";

const app = express();
const PORT = 3454;
const HOST = "10.0.2.16";

app.use(express.json());

const conexion = await mysql.createConnection({
    host: "10.0.2.15",
    user: "usuario_consulta",
    password: "tu_password",
    database: "nombre_de_tu_base"
});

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

app.listen(PORT, HOST, () => {
    console.log(`Servidor corriendo en http://${HOST}:${PORT}`);
});
```

### Arranque del servidor

```bash
node index.js
```

---

## VM3 - Servidor Frontend

### Instalacion de Apache

Se instalo Apache2 y se configuro para escuchar en el puerto 8080.

### Ubicacion del archivo

```
/var/www/html/front_registro/index.html
```

### Codigo del frontend (index.html)

La interfaz consiste en un formulario HTML simple que consume los endpoints del backend mediante la Fetch API.

- El boton Guardar envia los datos al endpoint `POST /grabaAlumnos` y muestra un mensaje segun el resultado.
- El boton Consultar llama al endpoint `GET /consultarAlumnos` y muestra los resultados en una tabla.

La variable `BACKEND` en el script debe apuntar a la IP del backend:

```javascript
const BACKEND = "http://10.0.2.16:3454";
```

---

## Acceso desde la PC fisica

Se configuro un reenvio de puertos adicional en VirtualBox para acceder al frontend desde el navegador del host:

```
IP_HOST:8080 → 10.0.2.17:8080
```

URL de acceso:

```
http://IP_DEL_HOST:8080/front_registro/index.html
```

---

## Flujo de datos del sistema

```
Navegador (PC fisica)
        |
        v
VM3 - Apache (Frontend) :8080
        |
        v
VM2 - Node.js (Backend) :3454
        |
        v
VM1 - MariaDB (Base de datos) :3306
```

Cada capa se comunica unicamente con la capa inmediatamente siguiente. El frontend nunca accede directamente a la base de datos.

---

## Orden de arranque

1. Iniciar VM1 y verificar que MariaDB este corriendo.
2. Iniciar VM2 y ejecutar `node index.js`.
3. Iniciar VM3 y verificar que Apache este corriendo.

Si el backend arranca antes que la base de datos, la conexion falla.
