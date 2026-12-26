const state = {
  source: 'intercom',
  framework: 'nextjs',
  auth: 'clerk',
  backend: 'node',
  apiKey: 'glp_live_9f8a2c4e1b7d',
  signedJwt: true,
  attrs: ['email', 'name', 'plan', 'company'],
  activeTab: 'client',
  activeView: 'setup',
  lastCode: '',
  lastJwt: ''
};

const sampleValues = {
  email: 'sofia@terrafirma.io',
  name: 'Sofia Marin',
  plan: 'Growth',
  company: { id: 'terrafirma-surveys', name: 'Terrafirma Surveys' },
  value: 499
};

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getLangKeywords(lang) {
  if (lang === 'python') {
    return /\b(import|from|def|return|if|not|as|None|True|False|await|async)\b/g;
  }
  if (lang === 'go') {
    return /\b(package|import|func|return|if|err|nil|var|const|string|int64)\b/g;
  }
  if (lang === 'swift') {
    return /\b(import|func|let|var|return|if|guard|else|async|await|throws|try|true|false|Bool|String|Double|Int)\b/g;
  }
  if (lang === 'kotlin') {
    return /\b(import|class|override|fun|val|var|return|if|null|apply|true|false|String|Double)\b/g;
  }
  return /\b(import|export|from|const|let|var|function|async|await|return|if|else|new|throw|true|false|null|undefined|type|React)\b/g;
}

function highlightCodeLine(rawLine, lang) {
  if (lang === 'diff') {
    return escapeHtml(rawLine);
  }

  const escaped = escapeHtml(rawLine);

  // Single-pass tokenizer so generated <span> markup is never re-matched
  const kwList = getLangKeywords(lang).source;
  const commentPat = lang === 'python' ? '#.*$' : '//.*$';
  const tokenRegex = new RegExp(
    `(${commentPat})` +
      `|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)` +
      `|(${kwList})` +
      `|\\b(Gleap|NextResponse|JSONResponse|FastAPI|HTTPException|Application|UIApplication|GleapUserProperties|GleapUserProperty|jwt|crypto|os|time|http|hmac)\\b` +
      `|\\b(\\d+(?:\\.\\d+)?)\\b` +
      `|\\b([A-Za-z_][A-Za-z0-9_]*)(?=\\s*\\()`,
    'g'
  );

  return escaped.replace(
    tokenRegex,
    (match, comment, str, kw, typeName, num, fnName) => {
      if (comment) return `<span class="tok-com">${comment}</span>`;
      if (str) return `<span class="tok-str">${str}</span>`;
      if (kw) return `<span class="tok-kw">${kw}</span>`;
      if (typeName) return `<span class="tok-type">${typeName}</span>`;
      if (num) return `<span class="tok-num">${num}</span>`;
      if (fnName) return `<span class="tok-fn">${fnName}</span>`;
      return match;
    }
  );
}

function renderCodeLines(rawCode, lang) {
  const lines = rawCode.split('\n');
  return lines
    .map((line, i) => {
      let rowClass = 'code-line';
      if (lang === 'diff') {
        if (line.startsWith('+')) rowClass += ' diff-add';
        else if (line.startsWith('-')) rowClass += ' diff-del';
      }
      const html = highlightCodeLine(line, lang) || ' ';
      return `<span class="${rowClass}"><span class="ln">${i + 1}</span><span class="lc">${html}</span></span>`;
    })
    .join('');
}

function buildJsAttrProps(indent = '  ') {
  const entries = {
    email: `email: user.email,`,
    name: `name: user.fullName,`,
    plan: `plan: user.plan,`,
    company: `company: { id: user.companyId, name: user.companyName },`,
    value: `value: user.mrrValue,`
  };
  const selected = state.attrs.map((a) => `${indent}${entries[a]}`);
  return selected.length ? selected.join('\n') : `${indent}// Add user claims on the left rail`;
}

function buildJwtClaimLines(lang) {
  const map = {
    node: {
      email: '    email: user.email,',
      name: '    name: user.fullName,',
      plan: '    plan: user.plan,',
      company: '    company: { id: user.companyId, name: user.companyName },',
      value: '    value: user.mrrValue,'
    },
    python: {
      email: '        "email": user.email,',
      name: '        "name": user.full_name,',
      plan: '        "plan": user.plan,',
      company: '        "company": {"id": user.company_id, "name": user.company_name},',
      value: '        "value": user.mrr_value,'
    },
    go: {
      email: '\t\t"email":   user.Email,',
      name: '\t\t"name":    user.FullName,',
      plan: '\t\t"plan":    user.Plan,',
      company: '\t\t"company": map[string]string{"id": user.CompanyID, "name": user.CompanyName},',
      value: '\t\t"value":   user.MRRValue,'
    }
  };
  return state.attrs.map((a) => map[lang][a]).join('\n');
}

function getClientSnippet() {
  const key = state.apiKey.trim() || 'YOUR_GLEAP_API_KEY';

  if (state.framework === 'nextjs' || state.framework === 'react') {
    const isNext = state.framework === 'nextjs';
    const file = isNext ? 'components/GleapProvider.tsx' : 'src/GleapProvider.tsx';
    const directive = isNext ? '"use client";\n\n' : '';

    let authImport = '';
    let userEffectBody = '';

    if (state.auth === 'clerk') {
      authImport = isNext
        ? 'import { useUser } from "@clerk/nextjs";'
        : 'import { useUser } from "@clerk/clerk-react";';
      userEffectBody = `  const { user, isLoaded } = useUser();

  useEffect(() => {
    if (!isLoaded) return;
    if (!user) {
      Gleap.clearIdentity();
      return;
    }
${
  state.signedJwt
    ? `    async function signIn() {
      const fetchToken = async () => {
        const res = await fetch("/api/gleap-token");
        if (!res.ok) throw new Error("Failed to fetch Gleap token");
        const { token } = await res.json();
        return token;
      };
      Gleap.setUserJwtProvider(fetchToken);
      await Gleap.setUserJwt(await fetchToken());
    }
    signIn();`
    : `    Gleap.identify(user.id, {
${buildJsAttrProps('      ')}
    });`
}
  }, [isLoaded, user]);`;
    } else if (state.auth === 'auth0') {
      authImport = 'import { useAuth0 } from "@auth0/auth0-react";';
      userEffectBody = `  const { user, isAuthenticated, isLoading } = useAuth0();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated || !user) {
      Gleap.clearIdentity();
      return;
    }
${
  state.signedJwt
    ? `    async function signIn() {
      const fetchToken = async () => {
        const res = await fetch("/api/gleap-token");
        const { token } = await res.json();
        return token;
      };
      Gleap.setUserJwtProvider(fetchToken);
      await Gleap.setUserJwt(await fetchToken());
    }
    signIn();`
    : `    Gleap.identify(user.sub, {
${buildJsAttrProps('      ')}
    });`
}
  }, [isLoading, isAuthenticated, user]);`;
    } else if (state.auth === 'supabase') {
      authImport = 'import { supabase } from "@/lib/supabase";';
      userEffectBody = `  useEffect(() => {
    let active = true;

    async function syncSession() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        Gleap.clearIdentity();
        return;
      }
${
  state.signedJwt
    ? `      const fetchToken = async () => {
        const res = await fetch("/api/gleap-token");
        const { token } = await res.json();
        return token;
      };
      Gleap.setUserJwtProvider(fetchToken);
      await Gleap.setUserJwt(await fetchToken());`
    : `      Gleap.identify(user.id, {
${buildJsAttrProps('        ')}
      });`
}
    }

    syncSession();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      syncSession();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);`;
    } else {
      authImport = 'import { useSession } from "@/lib/auth";';
      userEffectBody = `  const { user, status } = useSession();

  useEffect(() => {
    if (status === "loading") return;
    if (!user) {
      Gleap.clearIdentity();
      return;
    }
${
  state.signedJwt
    ? `    async function signIn() {
      const fetchToken = async () => {
        const res = await fetch("/api/gleap-token");
        const { token } = await res.json();
        return token;
      };
      Gleap.setUserJwtProvider(fetchToken);
      await Gleap.setUserJwt(await fetchToken());
    }
    signIn();`
    : `    Gleap.identify(user.id, {
${buildJsAttrProps('      ')}
    });`
}
  }, [status, user]);`;
    }

    return {
      file,
      langLabel: 'TypeScript',
      lang: 'ts',
      tip: state.signedJwt
        ? 'Requires Gleap JS SDK <code>19.5.0+</code>. Renews tokens automatically via <code>setUserJwtProvider</code>.'
        : 'Unsigned mode is for apps without a backend. Toggle <strong>Signed JWT</strong> on to protect user fields.',
      code: `${directive}import { useEffect } from "react";
import Gleap from "gleap";
${authImport}

export function GleapProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    Gleap.initialize("${key}");
  }, []);

${userEffectBody}

  return <>{children}</>;
}`
    };
  }

  if (state.framework === 'ios') {
    const propsLines = state.attrs
      .map((a) => {
        if (a === 'email') return '    props.email = user.email';
        if (a === 'name') return '    props.name = user.fullName';
        if (a === 'plan') return '    props.customData = ["plan": user.plan]';
        if (a === 'company') return '    props.companyName = user.companyName';
        return '    props.value = user.mrrValue';
      })
      .join('\n');

    const code = state.signedJwt
      ? `import Gleap

// 1. Initialize once at launch (Gleap iOS SDK 19.4.0+)
func configureGleap() {
    Gleap.initialize(withToken: "${key}")
}

// 2. Authenticate with a server-signed HS256 JWT
func signInGleapUser() async throws {
    let token = try await fetchGleapJwtFromServer()
    Gleap.setUserJwtProvider { completion in
        Task {
            let refreshed = try? await fetchGleapJwtFromServer()
            completion(refreshed)
        }
    }
    try await Gleap.setUserJwt(token)
}

// 3. Clear session on logout
func signOutGleapUser() {
    Gleap.clearIdentity()
}`
      : `import Gleap

func configureGleap() {
    Gleap.initialize(withToken: "${key}")
}

// Unsigned identify (enable Signed JWT on the left for verified sessions)
func identifyGleapUser(user: AppUser) {
    let props = GleapUserProperty()
${propsLines || '    // Select user claims on the left rail'}
    Gleap.identifyContact(user.id, with: props)
}

func signOutGleapUser() {
    Gleap.clearIdentity()
}`;

    return {
      file: 'GleapManager.swift',
      langLabel: 'Swift',
      lang: 'swift',
      tip: state.signedJwt
        ? 'Requires Gleap iOS SDK <code>19.4.0+</code>. Call <code>clearIdentity()</code> before switching accounts.'
        : 'Unsigned contacts see limited history when signed sessions are enabled in Gleap.',
      code
    };
  }

  // Android Kotlin
  const ktLines = state.attrs
    .map((a) => {
      if (a === 'email') return '            setEmail(user.email)';
      if (a === 'name') return '            setName(user.fullName)';
      if (a === 'plan') return '            setCustomData(mapOf("plan" to user.plan))';
      if (a === 'company') return '            setCompanyName(user.companyName)';
      return '            setValue(user.mrrValue)';
    })
    .join('\n');

  const code = state.signedJwt
    ? `import io.gleap.Gleap

// 1. Initialize in Application.onCreate() (Android SDK 19.4.0+)
class MainApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        Gleap.initialize("${key}", this)
    }
}

// 2. Attach signed HS256 JWT + automatic renewal provider
fun signInGleapUser(token: String, fetchFreshToken: () -> String) {
    Gleap.getInstance().setUserJwtProvider { callback ->
        callback(fetchFreshToken())
    }
    Gleap.getInstance().setUserJwt(token)
}

// 3. Reset identity on logout
fun signOutGleapUser() {
    Gleap.getInstance().clearIdentity()
}`
    : `import io.gleap.Gleap
import io.gleap.GleapUserProperties

// Unsigned identify (enable Signed JWT on the left for verified sessions)
fun identifyGleapUser(user: AppUser) {
    val props = GleapUserProperties().apply {
${ktLines || '            // Select user claims on the left rail'}
    }
    Gleap.getInstance().identifyContact(user.id, props)
}

fun signOutGleapUser() {
    Gleap.getInstance().clearIdentity()
}`;

  return {
    file: 'GleapManager.kt',
    langLabel: 'Kotlin',
    lang: 'kotlin',
    tip: state.signedJwt
      ? 'Requires Gleap Android SDK <code>19.4.0+</code>. Pass <code>token</code> fetched from your authenticated backend.'
      : 'Unsigned contacts cannot update protected attributes once signed sessions are enabled.',
    code
  };
}

function getServerSnippet() {
  if (!state.signedJwt) {
    return {
      file: 'Backend Endpoint Not Required',
      langLabel: 'Info',
      lang: 'ts',
      tip: 'Toggle <strong>Signed JWT (HS256)</strong> on in the left rail to generate a production signing endpoint.',
      code: `// Signed JWT verification is currently turned OFF.
//
// Enable "Signed JWT (HS256)" on the left to generate a
// ready-to-paste Node.js, Python, or Go token-signing endpoint
// using GLEAP_IDENTITY_KEY_ID and GLEAP_IDENTITY_SECRET.`
    };
  }

  const claimSnippet = buildJwtClaimLines(state.backend);
  const authNote = {
    clerk: 'Clerk session',
    auth0: 'Auth0 verified JWT',
    supabase: 'Supabase Auth user',
    custom: 'verified app session'
  }[state.auth];

  if (state.backend === 'node') {
    const authImport =
      state.auth === 'clerk'
        ? 'import { currentUser } from "@clerk/nextjs/server";'
        : state.auth === 'supabase'
        ? 'import { createClient } from "@/lib/supabase/server";'
        : `// Replace with your ${authNote} helper`;
    const authRead =
      state.auth === 'clerk'
        ? '  const user = await currentUser();'
        : state.auth === 'supabase'
        ? '  const supabase = await createClient();\n  const { data: { user } } = await supabase.auth.getUser();'
        : `  const user = await getAuthenticatedUser(req); // from ${authNote}`;

    return {
      file: 'app/api/gleap-token/route.ts',
      langLabel: 'Node.js / TS',
      lang: 'ts',
      tip: 'Install <code>jsonwebtoken</code>. Never trust user IDs or emails sent in the request body.',
      code: `import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
${authImport}

export async function GET(req: Request) {
${authRead}
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = {
    userId: String(user.id),
${claimSnippet ? claimSnippet + '\n' : ''}  };

  const token = jwt.sign(payload, process.env.GLEAP_IDENTITY_SECRET!, {
    algorithm: "HS256",
    keyid: process.env.GLEAP_IDENTITY_KEY_ID!,
    expiresIn: "30m"
  });

  return NextResponse.json({ token });
}`
    };
  }

  if (state.backend === 'python') {
    return {
      file: 'routes/gleap_token.py',
      langLabel: 'Python (FastAPI)',
      lang: 'python',
      tip: 'Install <code>PyJWT</code>. Rotate keys safely via <code>headers={"kid": ...}</code> without downtime.',
      code: `import os
import time
import jwt
from fastapi import APIRouter, Depends, HTTPException

router = APIRouter()

@router.get("/api/gleap-token")
def get_gleap_token(user = Depends(require_authenticated_user)):
    # user must come from your verified ${authNote}
    if not user:
        raise HTTPException(status_code=401, detail="Unauthorized")

    now = int(time.time())
    payload = {
        "userId": str(user.id),
${claimSnippet ? claimSnippet + '\n' : ''}        "iat": now,
        "exp": now + 1800,
    }

    token = jwt.encode(
        payload,
        os.environ["GLEAP_IDENTITY_SECRET"],
        algorithm="HS256",
        headers={"kid": os.environ["GLEAP_IDENTITY_KEY_ID"]},
    )
    return {"token": token}`
    };
  }

  // Go
  return {
    file: 'handlers/gleap_token.go',
    langLabel: 'Go',
    lang: 'go',
    tip: 'Uses <code>github.com/golang-jwt/jwt/v5</code> with 30-minute expiry and explicit <code>kid</code> header.',
    code: `package handlers

import (
\t"encoding/json"
\t"net/http"
\t"os"
\t"time"
\t"github.com/golang-jwt/jwt/v5"
)

func GleapTokenHandler(w http.ResponseWriter, r *http.Request) {
\t// Extract user from your verified ${authNote}
\tuser, err := requireAuthenticatedUser(r)
\tif err != nil || user == nil {
\t\thttp.Error(w, "unauthorized", http.StatusUnauthorized)
\t\treturn
\t}

\tclaims := jwt.MapClaims{
\t\t"userId": user.ID,
${claimSnippet ? claimSnippet + '\n' : ''}\t\t"exp":    time.Now().Add(30 * time.Minute).Unix(),
\t}

\ttoken := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
\ttoken.Header["kid"] = os.Getenv("GLEAP_IDENTITY_KEY_ID")

\tsigned, err := token.SignedString([]byte(os.Getenv("GLEAP_IDENTITY_SECRET")))
\tif err != nil {
\t\thttp.Error(w, "failed to sign token", http.StatusInternalServerError)
\t\treturn
\t}

\tw.Header().Set("Content-Type", "application/json")
\tjson.NewEncoder(w).Encode(map[string]string{"token": signed})
}`
  };
}

function getMigrationSnippet() {
  const key = state.apiKey.trim() || 'YOUR_GLEAP_API_KEY';
  const isMobile = state.framework === 'ios' || state.framework === 'android';

  if (state.source === 'intercom') {
    if (state.framework === 'ios') {
      return {
        file: 'intercom-ios-to-gleap.diff',
        langLabel: 'Migration Diff',
        lang: 'diff',
        tip: 'Switch legacy Intercom mobile calls to Gleap signed JWTs so protected fields stay tamper-proof.',
        code: `- // REMOVE Intercom iOS initialization
- Intercom.setApiKey("ios_sdk-...", forAppId: "APP_ID")
- Intercom.setUserHash(intercomHash)
- let attrs = ICMUserAttributes()
- attrs.userId = user.id
- Intercom.loginUser(with: attrs)

+ // REPLACE with Gleap iOS SDK (19.4.0+)
+ Gleap.initialize(withToken: "${key}")
+ let token = try await fetchGleapJwtFromServer()
+ try await Gleap.setUserJwt(token)

- Intercom.logout()
+ Gleap.clearIdentity()`
      };
    }

    if (state.framework === 'android') {
      return {
        file: 'intercom-android-to-gleap.diff',
        langLabel: 'Migration Diff',
        lang: 'diff',
        tip: 'Keep <code>Accept user hash</code> off for new Gleap projects and issue tokens via <code>setUserJwt</code>.',
        code: `- // REMOVE Intercom Android init & hash
- Intercom.initialize(this, "android_sdk-...", "APP_ID")
- Intercom.client().setUserHash(intercomHash)
- Intercom.client().loginIdentifiedUser(Registration.create().withUserId(user.id))

+ // REPLACE with Gleap Android SDK (19.4.0+)
+ Gleap.initialize("${key}", this)
+ Gleap.getInstance().setUserJwt(tokenFromBackend)

- Intercom.client().logout()
+ Gleap.getInstance().clearIdentity()`
      };
    }

    return {
      file: 'intercom-web-to-gleap.diff',
      langLabel: 'Migration Diff',
      lang: 'diff',
      tip: 'Move user claims into your server-signed JWT so browsers can never spoof <code>email</code>, <code>plan</code>, or <code>company</code>.',
      code: `- // REMOVE legacy Intercom script & boot call
- window.Intercom("boot", {
-   app_id: "YOUR_INTERCOM_APP_ID",
-   user_id: user.id,
-   user_hash: intercomUserHash,
-   email: user.email,
-   name: user.fullName
- });

+ // REPLACE with Gleap JS SDK (19.5.0+)
+ Gleap.initialize("${key}");
+ ${state.signedJwt ? 'const { token } = await (await fetch("/api/gleap-token")).json();\n+ Gleap.setUserJwtProvider(fetchGleapToken);\n+ await Gleap.setUserJwt(token);' : `Gleap.identify(user.id, {\n${buildJsAttrProps('+   ')}\n+ });`}

- window.Intercom("shutdown");
+ Gleap.clearIdentity();`
    };
  }

  // Migrating from Legacy userHash -> Signed Identity Tokens (JWT)
  if (isMobile) {
    const langCall =
      state.framework === 'ios'
        ? `- // OLD legacy userHash identification\n- Gleap.identifyContact(user.id, with: props, userHash: legacyHmacHash)\n\n+ // NEW signed identity token (SDK 19.4.0+)\n+ Gleap.setUserJwtProvider { completion in fetchFreshJwt(completion) }\n+ try await Gleap.setUserJwt(tokenFromBackend)`
        : `- // OLD legacy userHash identification\n- Gleap.getInstance().identifyContact(user.id, props, legacyHmacHash)\n\n+ // NEW signed identity token (SDK 19.4.0+)\n+ Gleap.getInstance().setUserJwtProvider { cb -> cb(fetchFreshJwt()) }\n+ Gleap.getInstance().setUserJwt(tokenFromBackend)`;

    return {
      file: `userhash-${state.framework}-upgrade.diff`,
      langLabel: 'Upgrade Diff',
      lang: 'diff',
      tip: 'Existing projects keep accepting <code>userHash</code> until you switch it off under <em>Customer identity</em>.',
      code: `- // Remove raw project secret HMAC signing on backend
- const userHash = hmacSha256(PROJECT_SECRET, user.id)
${langCall}`
    };
  }

  return {
    file: 'userhash-to-signed-jwt.diff',
    langLabel: 'Upgrade Diff',
    lang: 'diff',
    tip: 'Zero-downtime rollout: turn on signed sessions, watch <em>Signed logins</em>, then disable <code>Accept user hash</code>.',
    code: `- // OLD: Legacy HMAC-SHA256 userHash
- const userHash = crypto
-   .createHmac("sha256", process.env.GLEAP_SECRET_KEY!)
-   .update(userId)
-   .digest("hex");
- Gleap.identify(userId, { email, name, plan }, userHash);

+ // NEW: Short-lived HS256 Identity JWT (Gleap JS SDK 19.5.0+)
+ const token = jwt.sign(
+   { userId, email, name, plan },
+   process.env.GLEAP_IDENTITY_SECRET!,
+   { algorithm: "HS256", keyid: process.env.GLEAP_IDENTITY_KEY_ID!, expiresIn: "30m" }
+ );
+ Gleap.setUserJwtProvider(fetchGleapToken);
+ await Gleap.setUserJwt(token);`
  };
}

function renderActiveCode() {
  let snippet;
  if (state.activeTab === 'client') snippet = getClientSnippet();
  else if (state.activeTab === 'server') snippet = getServerSnippet();
  else snippet = getMigrationSnippet();

  state.lastCode = snippet.code;
  document.getElementById('file-path').textContent = snippet.file;
  document.getElementById('lang-badge').textContent = snippet.langLabel;
  document.getElementById('code-block').innerHTML = renderCodeLines(snippet.code, snippet.lang);
  document.getElementById('ide-tip').innerHTML = snippet.tip;

  const legacyCodeEl = document.getElementById('legacy-check-code');
  if (legacyCodeEl) {
    legacyCodeEl.textContent =
      state.source === 'intercom' ? 'widget.intercom.io' : 'legacy userHash';
  }
}

// Base64URL encoding for genuine HS256 JWT generation
function toBase64UrlBytes(bytes) {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function toBase64UrlJson(obj) {
  const enc = new TextEncoder();
  return toBase64UrlBytes(enc.encode(JSON.stringify(obj)));
}

async function generateLiveJwt() {
  const userId = document.getElementById('sim-userid').value.trim() || 'usr_demo';
  const kid = document.getElementById('sim-kid').value.trim() || 'gk_prod_01';
  const secret = document.getElementById('sim-secret').value.trim() || 'sk_test_demo';

  const header = { alg: 'HS256', typ: 'JWT', kid };
  const now = Math.floor(Date.now() / 1000);
  const payload = { userId };

  state.attrs.forEach((attr) => {
    payload[attr] = sampleValues[attr];
  });
  payload.iat = now;
  payload.exp = now + 1800;

  const headerB64 = toBase64UrlJson(header);
  const payloadB64 = toBase64UrlJson(payload);
  const signingInput = `${headerB64}.${payloadB64}`;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(signingInput));
  const sigB64 = toBase64UrlBytes(new Uint8Array(sigBuf));

  state.lastJwt = `${signingInput}.${sigB64}`;

  document.getElementById('jwt-header-part').textContent = headerB64;
  document.getElementById('jwt-payload-part').textContent = payloadB64;
  document.getElementById('jwt-sig-part').textContent = sigB64;

  document.getElementById('decoded-header').textContent = JSON.stringify(header, null, 2);
  document.getElementById('decoded-payload').textContent = JSON.stringify(payload, null, 2);
}

function setView(viewName) {
  state.activeView = viewName;
  const setupPane = document.getElementById('view-setup');
  const verifyPane = document.getElementById('view-verify');

  setupPane.hidden = viewName !== 'setup';
  verifyPane.hidden = viewName !== 'verify';

  document.querySelectorAll('.step-tab').forEach((btn) => {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  if (viewName === 'verify') {
    generateLiveJwt();
  }
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

function updateProgress() {
  const boxes = Array.from(document.querySelectorAll('.preflight-cb'));
  let done = 0;
  boxes.forEach((cb) => {
    const row = cb.closest('.ready-item');
    if (cb.checked) {
      done += 1;
      row.classList.add('checked');
    } else {
      row.classList.remove('checked');
    }
  });
  const pct = Math.round((done / boxes.length) * 100);
  document.getElementById('progress-bar').style.width = `${pct}%`;
  document.getElementById('progress-text').textContent = `${done} of ${boxes.length} complete`;
}

// Event Wiring
document.querySelectorAll('.step-tab').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

document.getElementById('goto-verify-btn').addEventListener('click', () => setView('verify'));
document.getElementById('back-to-code-btn').addEventListener('click', () => setView('setup'));

document.querySelectorAll('#source-group .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#source-group .seg-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-checked', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-checked', 'true');
    state.source = btn.dataset.source;
    renderActiveCode();
  });
});

document.querySelectorAll('#framework-group .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#framework-group .seg-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-checked', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-checked', 'true');
    state.framework = btn.dataset.framework;
    renderActiveCode();
  });
});

document.getElementById('auth-select').addEventListener('change', (e) => {
  state.auth = e.target.value;
  renderActiveCode();
});

document.getElementById('backend-select').addEventListener('change', (e) => {
  state.backend = e.target.value;
  renderActiveCode();
});

document.getElementById('api-key-input').addEventListener('input', (e) => {
  state.apiKey = e.target.value;
  renderActiveCode();
});

document.getElementById('toggle-jwt').addEventListener('change', (e) => {
  state.signedJwt = e.target.checked;
  renderActiveCode();
});

document.querySelectorAll('#claim-pills .claim-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    const attr = pill.dataset.attr;
    const isPressed = pill.getAttribute('aria-pressed') === 'true';
    pill.setAttribute('aria-pressed', String(!isPressed));
    pill.classList.toggle('active', !isPressed);

    if (!isPressed) {
      if (!state.attrs.includes(attr)) state.attrs.push(attr);
    } else {
      state.attrs = state.attrs.filter((a) => a !== attr);
    }
    renderActiveCode();
    generateLiveJwt();
  });
});

document.querySelectorAll('.ide-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.ide-tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    state.activeTab = tab.dataset.tab;
    renderActiveCode();
  });
});

document.getElementById('copy-code-btn').addEventListener('click', async () => {
  await copyText(state.lastCode);
  const btn = document.getElementById('copy-code-btn');
  const label = document.getElementById('copy-code-label');
  btn.classList.add('copied');
  label.textContent = 'Copied';
  setTimeout(() => {
    btn.classList.remove('copied');
    label.textContent = 'Copy';
  }, 1500);
});

['sim-userid', 'sim-kid', 'sim-secret'].forEach((id) => {
  document.getElementById(id).addEventListener('input', generateLiveJwt);
});

document.getElementById('copy-jwt-btn').addEventListener('click', async () => {
  await copyText(state.lastJwt);
  const label = document.getElementById('copy-jwt-label');
  label.textContent = 'Copied JWT ✓';
  setTimeout(() => {
    label.textContent = 'Copy Signed JWT';
  }, 1500);
});

document.querySelectorAll('.preflight-cb').forEach((cb) => {
  cb.addEventListener('change', updateProgress);
});

// Initial Boot
renderActiveCode();
generateLiveJwt();
updateProgress();
