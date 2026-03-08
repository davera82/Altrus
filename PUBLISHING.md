# Guía de Publicación — Altrus

Esta guía cubre el proceso completo para publicar Altrus en el App Store (iOS) y Google Play (Android) usando EAS (Expo Application Services).

---

## 1. Requisitos previos

### Cuentas necesarias
- **Apple Developer Program**: $99 USD/año → [developer.apple.com](https://developer.apple.com)
- **Google Play Developer**: $25 USD (pago único) → [play.google.com/console](https://play.google.com/console)
- **Cuenta Expo (EAS)**: Gratis → [expo.dev](https://expo.dev)

### Herramientas
```bash
npm install -g eas-cli
```

---

## 2. Configuración inicial de EAS

### Iniciar sesión en Expo
```bash
eas login
```

### Vincular el proyecto
```bash
eas init
```
Esto generará un `projectId` único. Copia ese ID y reemplaza `"TU_EAS_PROJECT_ID"` en `app.json` → `extra.eas.projectId`.

También actualiza `"owner"` en `app.json` con tu nombre de usuario de Expo.

---

## 3. Configurar app.json

Antes de hacer el build, actualiza estos valores en `app.json`:

| Campo | Valor actual | Qué hacer |
|-------|-------------|-----------|
| `expo.owner` | `"TU_EXPO_USERNAME"` | Tu usuario de Expo |
| `extra.eas.projectId` | `"TU_EAS_PROJECT_ID"` | El ID que generó `eas init` |
| `ios.bundleIdentifier` | `"com.altrus"` | Cambia si necesitas otro (ej: `com.tuempresa.altrus`) |
| `android.package` | `"com.altrus"` | Debe coincidir con lo registrado en Google Play |

---

## 4. Configurar el backend de producción

Tu app necesita un backend desplegado. Opciones:

### Opción A: Desplegar en Replit
1. En Replit, ve a la pestaña "Deploy"
2. Selecciona "Production" y confirma
3. Tu API estará en `https://tu-app.replit.app`

### Opción B: Otro hosting
Despliega el servidor Express en Railway, Render, Fly.io, o similar.

### Actualizar la URL del API
Una vez desplegado, configura la variable de entorno en EAS:

```bash
eas env:create --name EXPO_PUBLIC_DOMAIN --value tu-dominio-produccion.com:443 --environment production
```

También actualiza el `origin` del plugin `expo-router` en `app.json`:
```json
["expo-router", { "origin": "https://tu-dominio-produccion.com" }]
```

---

## 5. Configurar RevenueCat para producción

### App Store (iOS)
1. En [App Store Connect](https://appstoreconnect.apple.com), crea los productos de suscripción:
   - `altrus_pro_monthly` — Plan Pro
   - `altrus_asesor_monthly` — Plan Asesor
2. Crea un "Subscription Group" llamado "Altrus Premium"
3. Genera un "App-Specific Shared Secret" en App Store Connect
4. En [RevenueCat](https://app.revenuecat.com):
   - Crea un proyecto iOS con tu bundle ID
   - Ingresa el Shared Secret
   - Configura los productos y offerings

### Google Play (Android)
1. En [Google Play Console](https://play.google.com/console), crea las suscripciones:
   - `altrus_pro_monthly` — Plan Pro
   - `altrus_asesor_monthly` — Plan Asesor
2. Genera un service account JSON para RevenueCat
3. En RevenueCat:
   - Agrega la app Android con tu package name
   - Sube el service account JSON
   - Configura los productos y offerings

### Actualizar API Keys
Reemplaza la API key de test de RevenueCat por las de producción:
- iOS: API Key pública de RevenueCat para Apple
- Android: API Key pública de RevenueCat para Google

Estas se configuran en tu código donde inicializas RevenueCat (busca `Purchases.configure`).

---

## 6. Credenciales y certificados

EAS puede manejar los certificados automáticamente:

```bash
eas credentials
```

### iOS
- EAS genera automáticamente los certificados de distribución y provisioning profiles
- Solo necesitas tu cuenta de Apple Developer

### Android
- EAS genera automáticamente el keystore para firmar la app
- Guarda una copia de seguridad del keystore (EAS lo hace por ti en la nube)

---

## 7. Hacer el build

### Build de prueba (TestFlight / APK interno)
```bash
# iOS — genera el build para TestFlight
eas build --platform ios --profile preview

# Android — genera un APK para pruebas internas
eas build --platform android --profile preview
```

### Build de producción
```bash
# iOS — genera el .ipa para App Store
eas build --platform ios --profile production

# Android — genera el .aab para Google Play
eas build --platform android --profile production

# Ambas plataformas a la vez
eas build --platform all --profile production
```

El build se ejecuta en los servidores de Expo. Tomará entre 10-30 minutos.

---

## 8. Subir a las tiendas

### Método automático (recomendado)
```bash
# Subir a App Store Connect
eas submit --platform ios

# Subir a Google Play (track interno)
eas submit --platform android

# Ambas
eas submit --platform all
```

### Método manual
- **iOS**: Descarga el `.ipa` desde [expo.dev](https://expo.dev) y súbelo con Transporter (app de Mac)
- **Android**: Descarga el `.aab` desde [expo.dev](https://expo.dev) y súbelo manualmente en Google Play Console

---

## 9. Checklist para App Store Connect

Antes de enviar a revisión de Apple, completa lo siguiente en App Store Connect:

- [ ] Nombre de la app: "Altrus"
- [ ] Subtítulo (máx 30 caracteres): "Fondos Mutuos Chile"
- [ ] Descripción completa en español
- [ ] Palabras clave: fondos mutuos, inversiones, Chile, finanzas, portfolio
- [ ] Capturas de pantalla (iPhone 6.7", iPhone 6.1", iPad si aplica)
- [ ] Ícono de la app (1024×1024, sin transparencia, sin esquinas redondeadas)
- [ ] Categoría: Finanzas
- [ ] URL de privacidad: `https://tu-dominio.com/privacy`
- [ ] URL de términos de uso: `https://tu-dominio.com/terms`
- [ ] Información de contacto del desarrollador
- [ ] Configurar precios de suscripción en todos los países
- [ ] Cuenta demo para el equipo de revisión de Apple (email + contraseña)
- [ ] Notas para el revisor explicando la funcionalidad de la app

### Razones comunes de rechazo por Apple
1. **Guideline 3.1.2**: Suscripciones sin texto legal visible → Ya implementado en la pantalla de Suscripción
2. **Guideline 5.1**: Sin opción de eliminar datos → Ya implementado en Legal y Privacidad
3. **Guideline 2.1**: App crashes o bugs → Probar exhaustivamente antes de enviar
4. **Metadata**: Screenshots que no coinciden con la app real

---

## 10. Checklist para Google Play Console

- [ ] Nombre de la app: "Altrus"
- [ ] Descripción corta (máx 80 caracteres)
- [ ] Descripción completa en español
- [ ] Capturas de pantalla (teléfono, tablet 7", tablet 10")
- [ ] Ícono de la app (512×512)
- [ ] Gráfico de funciones (1024×500)
- [ ] Categoría: Finanzas
- [ ] URL de privacidad
- [ ] Clasificación de contenido (completar cuestionario)
- [ ] Declaración de publicidad
- [ ] Sección de seguridad de datos (Data Safety)
- [ ] Configurar precios de suscripción
- [ ] Formulario de acceso a la app (cuenta demo)

---

## 11. Después de publicar

### Actualizaciones
Para publicar una nueva versión:
1. Incrementa `version` en `app.json` (ej: "1.0.1")
2. `ios.buildNumber` y `android.versionCode` se incrementan automáticamente con `autoIncrement: true`
3. Ejecuta `eas build` y `eas submit` nuevamente

### Monitoreo
- RevenueCat Dashboard para métricas de suscripción
- App Store Connect / Google Play Console para crashes y analytics
- Expo Dashboard para builds y updates

---

## 12. Configuración de eas.json para submit automático

Antes de usar `eas submit`, actualiza los placeholders en `eas.json`:

```json
{
  "submit": {
    "production": {
      "ios": {
        "appleId": "tu-email@icloud.com",
        "ascAppId": "1234567890",
        "appleTeamId": "ABCDE12345"
      },
      "android": {
        "serviceAccountKeyPath": "./google-services.json",
        "track": "internal"
      }
    }
  }
}
```

- `appleId`: Tu email de Apple Developer
- `ascAppId`: El ID numérico de tu app en App Store Connect
- `appleTeamId`: Tu Team ID de Apple Developer (visible en developer.apple.com → Membership)
- `serviceAccountKeyPath`: Ruta al JSON del service account de Google Play

---

## Resumen de comandos

| Acción | Comando |
|--------|---------|
| Iniciar sesión | `eas login` |
| Vincular proyecto | `eas init` |
| Build preview (iOS) | `eas build --platform ios --profile preview` |
| Build preview (Android) | `eas build --platform android --profile preview` |
| Build producción | `eas build --platform all --profile production` |
| Subir a tiendas | `eas submit --platform all` |
| Ver credenciales | `eas credentials` |
| Ver builds | `eas build:list` |
