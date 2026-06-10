# Configuración de SSH y Networking en VirtualBox

Esta guía detalla el proceso para establecer conexiones SSH desde un host físico hacia máquinas virtuales (VMs) Ubuntu en VirtualBox, utilizando una arquitectura de red NAT con reenvío de puertos.

---

## 1. Configuración de Red en VirtualBox

Para cada VM, es necesario configurar el adaptador de red en modo **Red NAT**. Además, se deben establecer reglas de **Reenvío de Puertos (Port Forwarding)** para permitir el acceso desde el host:

| Rol VM               | IP Invitado | Puerto Invitado | Puerto Anfitrión (Host) |
|----------------------|-------------|-----------------|-------------------------|
| Base de Datos (VM1)  | 10.0.2.15   | 22              | 2221                    |
| Backend (VM2)        | 10.0.2.16   | 22              | 2222                    |
| Frontend (VM3)       | 10.0.2.17   | 22              | 2223                    |

---

## 2. Preparación de la VM (Dentro de Ubuntu)

Tras instalar Ubuntu, asegúrate de que el servicio SSH esté activo y configurado correctamente.

**Instalar servidor SSH:**
```bash
sudo apt update
sudo apt install openssh-server -y
```

**Verificar estado:**
```bash
sudo systemctl status ssh
```

**Configurar IP Estática (Netplan):**

Edita el archivo en `/etc/netplan/` y asigna la IP correspondiente (ej. `10.0.2.15/24`) para evitar conflictos de comunicación. Aplica con:
```bash
sudo netplan apply
```

---

## 3. Resolución de Problemas Comunes

### A. "Connection Refused"

Si recibes este error, es porque el puerto está cerrado o el servicio no escucha.

**Causa:** El servicio SSH no está iniciado o el reenvío de puertos de VirtualBox no está aplicado.

**Solución:** Verifica `sudo systemctl status ssh` y asegúrate de que VirtualBox tenga la VM encendida y con una IP `10.0.2.x` asignada.

---

### B. "Permission Denied"

Si logras conectar pero se rechaza la contraseña:

**Autenticación por contraseña:** Asegúrate de que en `/etc/ssh/sshd_config` la opción `PasswordAuthentication` esté en `yes`.

**Reiniciar servicio:**
```bash
sudo systemctl restart ssh
```

---

### C. Conexión "Colgada" (Wait)

Si el comando se queda esperando, el firewall podría estar bloqueando el puerto.

**Solución:** Desactiva temporalmente el firewall para descartar bloqueos:
```bash
sudo ufw disable
```

---

## 4. Comando de Conexión Recomendado

Para evitar conflictos con llaves SSH preexistentes en tu máquina física y asegurar el acceso por contraseña, utiliza:

```bash
ssh -v usuario@localhost -p [PUERTO_HOST] -o PreferredAuthentications=password -o PubkeyAuthentication=no
```
