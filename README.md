# SOS Guard — PS04 Personal Emergency SOS & Trusted Responder Coordination

> **SIMULATION PROTOTYPE**: Built for the **HackIgnite 1.0 Hackathon (PS04)**. Every SOS alert, simulated GPS track, battery fallback, and responder notification is simulated locally or inside Firebase test projects—**never contact real emergency services or dispatch systems**.

## Stack

- **Mobile App**: React Native (`0.88.2`), Expo SDK 58 (`~58.1.3`), TypeScript (`strict`), React Navigation v7 (`@react-navigation/native-stack`), `react-native-maps` (with `.web.tsx` coordinate radar fallback for Expo Web), `expo-location`, `expo-battery`
- **Backend / Sync**: Firebase Modular SDK v13 (`firebase/auth`, `firebase/firestore` with `AsyncStorage` persistence) + local `AsyncStorage` simulation engine when `.env` Firebase credentials are omitted
- **Testing & Linting**: Jest (`jest-expo`), `tsc --noEmit`, ESLint (`eslint-config-expo`), `expo-doctor`

## Implemented Screens & Flows

1. **Splash, Login & Registration (`USER` / `RESPONDER`)** with role-based navigation and quick demo accounts (`asha@sos.sim`, `priya@sos.sim`)
2. **User Dashboard**: Prominent circular red one-tap SOS trigger, battery readout (`expo-battery` + simulated fallback), active alert resume card
3. **5-Second SOS Countdown & Cancellation**: Cancellable `PENDING -> CANCELLED` accidental-tap protection window (`PENDING -> ACTIVE` upon expiry)
4. **Active Emergency Screen**: Live status, `Stop Sharing Location`, `I'm Safe (Resolve SOS)`, Live Map link
5. **Trusted Contacts Management**: Configure `PRIMARY` & `SECONDARY` trusted responders, quick-add registered responders, toggle priority, remove contacts
6. **Live GPS & Simulated Location Map**: Continuous coordinate updates stored in `locationUpdates`, simulated movement modes (`SIM_WALKING`, `SIM_VEHICLE`, `SIM_STATIONARY`), `expo-location` device GPS, individual markers + trajectories + incident centers
7. **Multi-User SOS Detection & Incident Grouping**: Haversine distance (`<= 500 m`) + timestamp window (`<= 5 min / 300 s`) compared against the incident anchor alert (preventing chain drift) while keeping every individual `SOSAlert` and resolution independent
8. **Responder Command Center, Incident List & Incident Details**: Live active incident/alert counters, distance & estimated ETA (`~N min (estimate)`), independent per-user Acknowledge / En Route / Resolve buttons, and automatic escalation sweep
9. **Judge Simulation Mode**: Interactive 5+ user hackathon showcase (Users A, B, C grouped nearby; Distant User D; Late User E; escalation timeout; independent resolution)

## Setup & Execution

```powershell
# 1. Install dependencies
npm install

# 2. Configure Firebase keys (optional — app runs in Local Simulation Mode without .env)
Copy-Item .env.example .env

# 3. Run typecheck, ESLint, and Jest test suite
npm run typecheck
npm run lint
npm test -- --watchAll=false

# 4. Launch Expo dev server (Android / iOS / Web)
npx expo start
```

## Firebase Configuration

- Update `.env` (never committed; excluded in `.gitignore`) with your Firebase Web App credentials from Firebase Console.
- Deploy Firestore rules and indexes via `firebase deploy --only firestore:rules,firestore:indexes` using `firebase.json`.
