<script setup lang="ts">
import { ref } from 'vue'
import Dashboard from './components/Dashboard.vue'
import QuestionList from './components/QuestionList.vue'

const activeTab = ref('dashboard')
const tabs = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'generation', label: 'Generation' },
]
</script>

<template>
  <div class="flex h-screen">
    <nav class="w-[200px] shrink-0 border-r border-line py-5">
      <h2 class="mb-4 px-4">Quiz</h2>
      <ul>
        <li
          v-for="tab in tabs"
          :key="tab.id"
          class="cursor-pointer px-4 py-2.5 text-sm hover:bg-line"
          :class="activeTab === tab.id ? 'border-l-[3px] border-accent font-semibold text-accent' : 'text-muted'"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </li>
      </ul>
    </nav>
    <!-- The scroll container fills the rest of the screen, so its scrollbar sits at the window edge.
         The inner div limits the readable width. -->
    <main class="min-w-0 flex-1 overflow-y-auto px-6 py-8">
      <div class="max-w-[800px]">
        <Dashboard v-if="activeTab === 'dashboard'" />
        <QuestionList v-if="activeTab === 'generation'" />
      </div>
    </main>
  </div>
</template>
