<script setup lang="ts">
import { ref } from 'vue'
import Dashboard from './components/Dashboard.vue'
import QuestionList from './components/QuestionList.vue'
import QualityAnalytics from './components/QualityAnalytics.vue'

const activeTab = ref('dashboard')
const tabs = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'generation', label: 'Generation' },
  { id: 'quality', label: 'Quality' },
]
</script>

<template>
  <div class="layout">
    <nav class="sidebar">
      <h2>Quiz</h2>
      <ul>
        <li
          v-for="tab in tabs"
          :key="tab.id"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </li>
      </ul>
    </nav>
    <main class="content">
      <div class="content-inner">
        <Dashboard v-if="activeTab === 'dashboard'" />
        <QuestionList v-if="activeTab === 'generation'" />
        <QualityAnalytics v-if="activeTab === 'quality'" />
      </div>
    </main>
  </div>
</template>
