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
        lista.innerHTML = ""; // Limpiar lista previa
        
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
