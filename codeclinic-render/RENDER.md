# CodeClinic on Render Free

## Deploy the backend

1. Extract the backend ZIP. Put the extracted files at the root of a private Git repository. Keep the Firebase credential file out of the repository.
2. In Render, select **New → Web Service** and connect that repository. Select **Node** and **Free**. Use `npm ci --omit=dev` as the build command and `npm start` as the start command. Set the health check path to `/health`.
3. Have the Firebase project owner provide a server service account for `codeclinic-1bc17` with Firestore data access and Firebase Authentication user management permissions. In the Render service's **Environment → Secret Files**, add the service account JSON as `firebase-service-account.json`. Add the environment variable `GOOGLE_APPLICATION_CREDENTIALS` with the value `/etc/secrets/firebase-service-account.json`. Keep the key out of Flutter, Git, and chat.
4. Deploy the service. Open `https://YOUR-SERVICE.onrender.com/health` and check for `{"status":"ok"}`.

## Connect the Flutter app

In Firebase Console, publish the project's `firestore.rules` to enable the user's solved-question reads. This can be published separately from Cloud Functions.

From the Flutter project directory:

```powershell
flutter run -d chrome --dart-define=CODECLINIC_BACKEND_URL=https://YOUR-SERVICE.onrender.com
```

Sign in with a Firebase online account. Submit a correct answer twice and check that XP is awarded once. Check Progress, Leaderboard, and a teacher account before sharing the APK. Open the health endpoint before a class demo if the service has been idle.

```powershell
flutter build apk --release --dart-define=CODECLINIC_BACKEND_URL=https://YOUR-SERVICE.onrender.com
```
