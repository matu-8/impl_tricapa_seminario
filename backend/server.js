import express from "express";
import mysql from "mysql2/promise";
import cors from "cors";

const app = express();
const PORT = 3454;
const HOST = "0.0.0.0";

//middlewares
app.use(cors());
app.use(express.json());
//conexion a base de datos
const conexion = await mysql.createConnection({
    host: "10.0.2.15",
    user: "usuario_consulta",
    password: "password",
    database: "registro_alumnos"
});

//rutas con las funcionalidades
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

//inicio del servidor
app.listen(PORT, HOST, () => {
    console.log(`Servidor corriendo en http://${HOST}:${PORT}`);
});
