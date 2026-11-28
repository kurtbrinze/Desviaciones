# Análisis Desviaciones · PANISA · Walmart GT

App web (un solo archivo `index.html`) que analiza por combinación **tienda + item** la venta contra el FCST de Walmart, proyecta el inventario día a día y sugiere **OC manuales** (Directas 810, CEDI 811/812) y **ajustes de FCST**.

**Privacidad:** todo se procesa en el navegador. Los reportes de Retail Link se leen desde las carpetas de la computadora y nunca se suben a ningún servidor.

## Uso

1. Abrir `index.html` (o el enlace de GitHub Pages) en **Chrome** o **Edge**.
2. Elegir las carpetas:
   - **IA Analisis Desviaciones** (FCST, Venta Semanal, Devoluciones, Instock, RTL, Frecuencias, Excel YF, OC Manuales, Ajuste FCST).
   - **DataBase\Fill Rate\Por Combinacion** (archivos `FR SMW yyyyww Combinacion.xlsx` por año).
3. **Actualizar datos** procesa solo los archivos nuevos y guarda la historia en `_datos\` dentro de la carpeta del proyecto.

Rutina: sábado (Venta, Devoluciones, Instock 35 días) · martes (Fill Rate) · miércoles (FCST).

## Salidas

- `OC Manuales\Solicitudes\OC ADD Cancel Date MM DD YYYY Directa.xlsx` / `… PANISA 1.xlsx` / `… PANISA 2.xlsx`
- `Ajuste FCST\Solicitudes\Ajuste FCST MM DD YYYY.xlsx` (formato provisional)

## Desarrollo

```
npm install
python3 build.py   # genera index.html desde src/
```

- `src/core.js`: lectura de reportes, calendario Walmart (semana 1 = último sábado en o antes del 1 de febrero), eventos, proyección y semáforo.
- `src/index.src.html`: interfaz.

## Centro de Control

Cada vez que se analizan los datos, la app deja un resumen en `localStorage`
(`cc.insight.desviaciones`) y avisa al Centro de Control por `postMessage`. El
resumen trae el Fill Rate de la última semana contra el objetivo, las
combinaciones con alerta con las 3 más urgentes, las OC manuales que hacen
falta, la venta vs FCST de la última semana y el próximo evento. Es lo que
muestra la tarjeta de Desviaciones en el inicio del centro.

## Items: tabla única Item NBR (V.11)
Dentro del Centro de Control, los items Walmart → clave (Item Directo, Item CD, descripción,
CID, EAN, activo) vienen de la tabla única **Item NBR** de Documentos (`rz.itemsWM` o
`Crudos/Tablas/Item_NBR.json`). El ITEM_Data del Excel YF ya no se usa para items (solo
STR_Data para tiendas). En Parámetros → Items solo se editan vida útil, VNPK, vendor CD y
código/descripción de OC. Fuera del centro, sin la tabla, se usa el Excel YF como antes.

## Devoluciones (V.12)
Panorama (conclusiones automáticas, indicadores contra la meta < 3.5%, tendencia de 12 semanas,
Pareto por tienda, venta contra devolución por tienda, mapa de calor tienda × clave, por clave y
por tienda), ficha de tienda (detalle por item en unidades y quetzales, días de inventario, semana
por semana) y ficha de clave. Filtros: semana, formato, canal, clave, tienda; Q o unidades.
Acciones por tienda + clave en `rz.devAcciones` y `_datos/devol_acciones.json`: «Bajar envío» lo
usa Entregas a CEDI (Sugerido envío) con `devDiasObj` días objetivo; «Ajuste FCST» mete la
combinación en Ajuste FCST con base = venta menos lo devuelto. Reporte en Excel (también en
Devoluciones/Reportes) y para imprimir. Parámetros: devMeta, devDiasObj.

## Historia desde las DB anuales (V.13)
Carga de datos → «Importar historia (DB)»: lee las pestañas VT SEMANAL y DEV SEMANAL de
DB_AAAA.xlsx (una fila por tienda + item, una columna por semana Walmart; se pueden elegir varios
años a la vez) y las guarda compactas en `_datos/historia_dev.json`. Devoluciones usa esa historia
para las semanas que no tienen Venta Semanal y Devoluciones de Retail Link (esas mandan).
