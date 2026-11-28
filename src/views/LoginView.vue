<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { login } from '../port/session'

const route = useRoute()
const router = useRouter()
const username = ref('')
const password = ref('')
const error = ref('')
const pending = ref(false)

async function submit() {
  error.value = ''
  pending.value = true
  try {
    await login(username.value.trim(), password.value)
    const next = typeof route.query.next === 'string' ? route.query.next : '/'
    await router.replace(next)
  } catch {
    error.value = 'Неверный логин или пароль'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="login">
    <form class="card" @submit.prevent="submit">
      <p class="mark">КС</p>
      <h1>Вход</h1>
      <label>Логин
        <input v-model="username" autocomplete="username" required />
      </label>
      <label>Пароль
        <input v-model="password" type="password" autocomplete="current-password" required />
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn-primary" type="submit" :disabled="pending">Войти</button>
      <p class="note">Тот же вход, что на crmdot.ru: POST /api/auth/login, токен ksvrn_token.</p>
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
}
h1 { font-size: 28px; letter-spacing: -0.03em; }
label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font-size: 13px; }
input {
  border-radius: 12px;
  border: 1px solid var(--lead-line);
  background: var(--lead-bg);
  color: var(--ink);
  padding: 10px 12px;
}
.error { color: #b42318; }
.note { color: var(--muted); font-size: 12px; }
</style>
