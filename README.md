# YouTube 5-Min Intent

Aplicación de la técnica "5 minutos de intención" para YouTube. Retrasa la reproducción 5 minutos cuando el usuario intenta reproducir un vídeo para fomentar la reflexión y reducir distracciones. Si el temporizador llega a 0:00, el usuario puede confirmar la reproducción o cerrar la pestaña. Además, tras 2 búsquedas consecutivas sin abrir vídeo, los resultados se ocultan durante 3 minutos.

Esta extensión fue escrita por GPT-5, con modificaciones menores hechas por mí.

## Archivos incluidos
- manifest.json (MV2 compatible con Firefox)
- background.js
- content.js
- popup.html, popup.js
- icons/icon.jpeg, icon-128.png, icon-48.png, icon-16.png
- README.md, LICENSE, CHANGELOG.md

## Instalación (modo temporal)
1. Abre `about:debugging#/runtime/this-firefox`.
2. Clic en "Load Temporary Add-on" y selecciona `manifest.json`.

## Empaquetado para AMO
1. Crea ZIP con los archivos de la extensión en la raíz (manifest.json en la raíz).
2. Sube el ZIP en https://addons.mozilla.org en tu cuenta de desarrollador.

## Uso
- Intenta reproducir un vídeo en YouTube: aparecerá un overlay con un temporizador de 5 minutos.
- Cuando el temporizador llega a 0:00, el botón "Sí, quiero ver" se habilita.
- Si cancelas, la pestaña se cierra.
- Si haces 2 búsquedas consecutivas sin abrir vídeos, la extensión oculta resultados por 3 minutos.
- Si hay varias pestañas con temporizador, solo una corre y las demás se pausan.

## Privacidad
Esta extensión no recopila, almacena ni comparte datos personales. Toda la información se mantiene localmente en el navegador.

## Contribuir
- Abre issues para bugs o mejoras.
- Pull requests bienvenidos. Mantén coherencia de estilo y añade tests si procede.

## Licencia
MIT — ver LICENSE.
