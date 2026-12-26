const state = {
  framework: 'nextjs',
  auth: 'clerk',
  apiKey: 'glp_live_9f8a2c4e1b7d',
  hmac: true,
  intercom: true,
  attrs: ['email', 'name', 'plan', 'company'],
  activeTab: 'client'
};

const frameworkLabels = {
  nextjs: 'Next.js App Router',
  react: 'React SPA',
  ios: 'iOS (Swift)',
  android: 'Android (Kotlin)'
};

const authLabels = {
  clerk: 'Clerk',
  auth0: 'Auth0',
  supabase: 'Supabase Auth',
  custom: 'Custom JWT / Session'
};

function getAttrObjectLines(indent = '        ') {
  const map = {
    email: `email: user.email,`,
    name: `name: user.fullName,`,
    plan: `customData: { plan: user.plan },`,
    company: `companyName: user.orgName,`,
    value: `value: user.mrrValue,`
  };
  return state.attrs.map((a) => `${indent}${map[a]}`).join('\n');
}

function getAuthHookSnippet() {
  if (state.auth === 'clerk') {
    return `import { useUser } from "@clerk/nextjs";\n  const { user, isSignedIn } = useUser();`;
  }
  if (state.auth === 'auth0') {
    return `import { useAuth0 } from "@auth0/auth0-react";\n  const { user, isAuthenticated: isSignedIn } = useAuth0();`;
  }
  if (state.auth === 'supabase') {
    return `// Read active session from your Supabase client\n  const { data: { user } } = await supabase.auth.getUser();`;
  }
  return `// Read user from your app's AuthContext / JWT session\n  const { user, isSignedIn } = useSession();`;
}

function generateClientCode() {
  const key = state.apiKey.trim() || 'YOUR_GLEAP_API_KEY';

  if (state.framework === 'nextjs' || state.framework === 'react') {
    const directive = state.framework === 'nextjs' ? `"use client";\n\n` : '';
    const hmacFetch = state.hmac
      ? `\n      // Fetch server-generated HMAC-SHA256 userHash\n      const res = await fetch("/api/gleap-auth");\n      const { userHash } = await res.json();\n`
      : '';
    const identifyCall = state.hmac
      ? `      Gleap.identify(user.id, {\n${getAttrObjectLines()}\n      }, userHash);`
      : `      Gleap.identify(user.id, {\n${getAttrObjectLines()}\n      });`;

    return {
      file: state.framework === 'nextjs' ? 'components/GleapProvider.tsx' : 'src/GleapProvider.tsx',
      lang: 'TypeScript / React',
      code: `${directive}import { useEffect } from "react";
import Gleap from "gleap";
${getAuthHookSnippet().split('\n')[0]}

export function GleapProvider({ children }: { children: React.ReactNode }) {
  ${getAuthHookSnippet().split('\n')[1]}

  useEffect(() => {
    Gleap.initialize("${key}");
  }, []);

  useEffect(() => {
    async function syncIdentity() {
      if (!user) {
        Gleap.clearIdentity();
        return;
      }${hmacFetch}
${identifyCall}
    }
    syncIdentity();
  }, [user]);

  return <>{children}</>;
}`
    };
  }

  if (state.framework === 'ios') {
    const hmacParam = state.hmac ? ', userHash: serverUserHash' : '';
    return {
      file: 'AppDelegate.swift',
      lang: 'Swift',
      code: `import Gleap

func application(_ application: UIApplication,
                 didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    Gleap.initialize(withToken: "${key}")
    return true
}

func syncGleapUser(userId: String, email: String, name: String${state.hmac ? ', serverUserHash: String' : ''}) {
    let identity = GleapUserProperty()
    identity.email = email
    identity.name = name
    Gleap.identifyContact(userId, with: identity${hmacParam})
}`
    };
  }

  // Android Kotlin
  const hmacArg = state.hmac ? ', serverUserHash' : '';
  return {
    file: 'MainApplication.kt',
    lang: 'Kotlin',
    code: `import io.gleap.Gleap
import io.gleap.GleapUserProperties

class MainApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        Gleap.initialize("${key}", this)
    }

    fun syncGleapUser(userId: String, email: String, name: String${state.hmac ? ', serverUserHash: String' : ''}) {
        val props = GleapUserProperties().apply {
            setEmail(email)
            setName(name)
        }
        Gleap.getInstance().identifyContact(userId, props${hmacArg})
    }
}`
  };
}

function generateServerCode() {
  if (!state.hmac) {
    return {
      file: 'HMAC Verification Disabled',
      lang: 'Note',
      code: `// Identity Verification (HMAC-SHA256) is currently toggled OFF.\n// Enable "Enforce HMAC-SHA256 Identity Verification" on the left\n// to generate a secure server-side userHash endpoint.`
    };
  }

  const authExtract =
    state.auth === 'clerk'
      ? `import { auth } from "@clerk/nextjs/server";\n\n  const { userId } = await auth();`
      : state.auth === 'supabase'
      ? `const { data: { user } } = await supabase.auth.getUser();\n  const userId = user?.id;`
      : `// Extract authenticated userId from your verified ${authLabels[state.auth]} session\n  const userId = session?.user?.id;`;

  return {
    file: 'app/api/gleap-auth/route.ts',
    lang: 'TypeScript (Node.js)',
    code: `import crypto from "crypto";
import { NextResponse } from "next/server";

export async function GET() {
  ${authExtract}

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.GLEAP_SECRET_KEY;
  if (!secret) {
    throw new Error("Missing GLEAP_SECRET_KEY environment variable");
  }

  // Compute exact HMAC-SHA256 hex digest expected by Gleap
  const userHash = crypto
    .createHmac("sha256", secret)
    .update(String(userId))
    .digest("hex");

  return NextResponse.json({ userId, userHash });
}`
  };
}

function generateMigrationCode() {
  const key = state.apiKey.trim() || 'YOUR_GLEAP_API_KEY';
  if (!state.intercom) {
    return {
      file: 'Intercom Migration Diff Disabled',
      lang: 'Note',
      code: `// Enable "Include Intercom -> Gleap Field Mapping" on the left\n// to view the exact drop-in replacement diff.`
    };
  }

  return {
    file: 'intercom-to-gleap.diff',
    lang: 'Migration Diff',
    code: `- // REMOVE legacy Intercom boot call
- window.Intercom("boot", {
-   app_id: "YOUR_INTERCOM_APP_ID",
-   user_id: user.id,
-   user_hash: intercomUserHash,
-   email: user.email,
-   name: user.fullName,
-   company: { name: user.orgName }
- });

+ // REPLACE with Gleap 2 (AI support + bug capture + Kai PR routing)
+ Gleap.initialize("${key}");
+ Gleap.identify(user.id, {
${getAttrObjectLines('+   ')}
+ }${state.hmac ? ', gleapUserHash' : ''});

- // REMOVE Intercom logout
- window.Intercom("shutdown");
+ // REPLACE with Gleap session cleanup
+ Gleap.clearIdentity();`
  };
}

function renderCode() {
  let result;
  if (state.activeTab === 'client') result = generateClientCode();
  else if (state.activeTab === 'server') result = generateServerCode();
  else result = generateMigrationCode();

  document.getElementById('file-label').textContent = result.file;
  document.getElementById('lang-label').textContent = result.lang;
  document.getElementById('code-block').textContent = result.code;

  const hmacText = state.hmac ? 'HMAC-SHA256 enabled' : 'Standard identify (no HMAC)';
  document.getElementById('code-subtitle').textContent =
    `${frameworkLabels[state.framework]} + ${authLabels[state.auth]} — ${hmacText}`;
}

async function computeHmacSha256(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function runSimulator() {
  const userId = document.getElementById('sim-userid').value.trim() || 'usr_demo';
  const secret = document.getElementById('sim-secret').value.trim() || 'sk_test_demo';
  const hash = await computeHmacSha256(secret, userId);

  const payload = {
    userId,
    userHash: hash,
    attributes: Object.fromEntries(
      state.attrs.map((a) => [
        a,
        a === 'email'
          ? 'founder@example.com'
          : a === 'name'
          ? 'Alex Rivera'
          : a === 'plan'
          ? 'scale'
          : a === 'company'
          ? 'Acme SaaS'
          : 499
      ])
    )
  };

  document.getElementById('sim-result').textContent = JSON.stringify(payload, null, 2);
}

function updateProgress() {
  const boxes = Array.from(document.querySelectorAll('.preflight-cb'));
  const done = boxes.filter((b) => b.checked).length;
  const pct = Math.round((done / boxes.length) * 100);
  document.getElementById('progress-bar').style.width = `${pct}%`;
  document.getElementById('progress-text').textContent = `${done} / ${boxes.length} completed`;
}

// Event Listeners
document.querySelectorAll('.choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.choice-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-checked', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-checked', 'true');
    state.framework = btn.dataset.framework;
    renderCode();
  });
});

document.getElementById('auth-select').addEventListener('change', (e) => {
  state.auth = e.target.value;
  renderCode();
});

document.getElementById('api-key-input').addEventListener('input', (e) => {
  state.apiKey = e.target.value;
  renderCode();
});

document.getElementById('toggle-hmac').addEventListener('change', (e) => {
  state.hmac = e.target.checked;
  renderCode();
});

document.getElementById('toggle-intercom').addEventListener('change', (e) => {
  state.intercom = e.target.checked;
  renderCode();
});

document.querySelectorAll('input[name="attr"]').forEach((cb) => {
  cb.addEventListener('change', () => {
    state.attrs = Array.from(document.querySelectorAll('input[name="attr"]:checked')).map(
      (el) => el.value
    );
    renderCode();
    runSimulator();
  });
});

document.querySelectorAll('.tab-btn').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    state.activeTab = tab.dataset.tab;
    renderCode();
  });
});

document.getElementById('copy-btn').addEventListener('click', async () => {
  const code = document.getElementById('code-block').textContent;
  await navigator.clipboard.writeText(code);
  const btn = document.getElementById('copy-btn');
  btn.textContent = 'Copied!';
  setTimeout(() => {
    btn.textContent = 'Copy Snippet';
  }, 1600);
});

document.getElementById('run-sim-btn').addEventListener('click', runSimulator);
document.querySelectorAll('.preflight-cb').forEach((cb) => {
  cb.addEventListener('change', updateProgress);
});

// Initial render
renderCode();
runSimulator();
updateProgress();
