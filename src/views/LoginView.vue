<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { demoLogin } from '../port/session'

const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const showPassword = ref(false)

async function submit() {
  demoLogin(email.value)
  const next = typeof route.query.next === 'string' ? route.query.next : '/'
  await router.replace(next)
}
</script>

<template>
  <main class="login">
    <form class="card" @submit.prevent="submit">
      <p class="mark">CRM</p>
      <h1>Вход</h1>
      <label>Email
        <input v-model="email" type="email" autocomplete="username" />
      </label>
      <label>Пароль
        <span class="secret">
          <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" />
          <button type="button" class="eye" :aria-label="showPassword ? 'Скрыть пароль' : 'Показать пароль'" @click="showPassword = !showPassword">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
              <circle cx="12" cy="12" r="2.5" />
              <path v-if="showPassword" d="M4 20 20 4" />
            </svg>
          </button>
        </span>
      </label>
      <button class="btn-primary" type="submit">Войти</button>
    </form>
  </main>
</template>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}
.card {
  width: min(420px, 100%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 28px;
  border-radius: 28px;
  background: var(--lead-bg);
  color: var(--ink);
  border: 1px solid var(--lead-line);
  box-shadow: var(--shadow);
}
.mark {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--field);
  font-weight: 800;
  font-size: 13px;
  letter-spacing: -0.04em;
}
h1 { font-size: 28px; letter-spacing: -0.03em; }
label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font-size: 13px; }
input {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  color: var(--ink);
  padding: 10px 12px;
}
.secret { position: relative; display: block; }
.secret input { padding-right: 42px; }
.eye {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
}
.eye svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.btn-primary { margin-top: 4px; }
</style>
