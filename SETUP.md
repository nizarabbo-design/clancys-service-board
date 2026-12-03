# Clancy's Service Board: setup

In this folder, **upload-this** is the app. The rest is for later changes.
Opening index.html by double-clicking will NOT work. It has to be online.

## 1. Put it online (about 5 minutes)
1. Make a free account at netlify.com.
2. Go to app.netlify.com/drop and drag the **upload-this** folder onto the page.
3. Open the address it gives you on your phone.
   - iPhone: Safari > Share > Add to Home Screen
   - Android: Chrome > menu > Install app (or Add to Home screen)

At this point it works fully, but each phone keeps its own bookings.

## 2. Switch on team sharing (about 10 minutes, free "Spark" plan)
1. console.firebase.google.com > create a project (Analytics not needed).
2. Authentication > Get started > Sign-in method > enable **Anonymous**.
   (Nobody sees a login. It only lets the database tell the app apart from random traffic.)
3. Firestore Database > Create database > a European location > production mode.
4. Firestore > Rules: delete what is there, paste everything from **firestore.rules**, Publish.
5. Project settings > Your apps > Web (</>) > register. Copy the values in `firebaseConfig`.
6. Open **upload-this/config.js** in a text editor and replace `null`, like this:
   window.CLANCY_FIREBASE = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };
7. In Netlify open your site > Deploys, and drag **upload-this** onto it again (same address).

## 3. Connect the team
1. On your phone: ⚙ > **Start team board**. Then ⚙ > **Copy link**.
2. Send the link to your team only. Opening it connects that phone.
3. iPhone home-screen app: it may not remember a link opened in Safari.
   Open the app from the home screen, tap ⚙, paste the link, tap Join.

## Before using real guest names
- There is no login, so **anyone who has the team link can see, change and delete bookings**.
- If the link gets out (for example someone leaves), start a new board: ⚙ > Leave team > Start team board.
  The old link still opens the old bookings until you delete them in the Firebase console.
- Guest names are personal data. Ask your manager before storing them outside ResDiary.
- Save a backup now and then: ⚙ > Save a backup.

## Check once, with two phones
Add a test booking on one. It should appear on the other within a few seconds, and both
should say "Team: up to date". Turn on flight mode, add another, turn it off: it should arrive.
