# Rancho · menús sin pensar

App web instalable (Android e iPhone) de la familia Trinchera. Dices qué te apetece y para qué días, y Rancho prepara el menú, las recetas, el modo cocina y la lista de la compra. Lee tickets con la cámara, guarda la despensa y se comparte por hogares con votación para cambiar platos.

- Web: HTML, CSS y JavaScript sin frameworks, publicada con GitHub Pages.
- Usuarios y datos: Supabase (mismo proyecto que Avanzada, tablas `rancho_*`). Ver `supabase.sql`.
- IA: función `supabase/functions/rancho-ai` con Gemini (secreto `GEMINI_API_KEY`).
- Demo sin servidor: abrir con `?demo`.

## Instrucción
Instrucción, el entrenador personal de la familia, vive en su propio repositorio (DumasCougar/instruccion). `instruccion/` solo redirige a su nueva dirección. `familia/` tiene la lista de apps y el aviso de apps nuevas.
