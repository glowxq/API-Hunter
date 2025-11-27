<template>
  <el-dialog
    v-model="visible"
    title=""
    width="480px"
    :before-close="handleClose"
    :close-on-click-modal="true"
    :close-on-press-escape="true"
    append-to-body
    class="contact-dialog"
    :show-close="false"
    :destroy-on-close="false"
    :modal="true"
    :lock-scroll="false"
  >
    <div class="contact-content">
      <!-- 关闭按钮 -->
      <el-button
        class="close-btn"
        size="small"
        text
        @click="handleClose"
        :icon="Close"
      />

      <!-- 萤火虫动画背景 -->
      <div class="firefly-container">
        <div class="firefly" v-for="i in 8" :key="i" :style="getFireflyStyle(i)"></div>
      </div>

      <!-- 主要内容 -->
      <div class="main-content">
        <!-- 萤火虫SVG图标 -->
        <div class="firefly-icon">
          <svg width="80" height="80" viewBox="0 0 100 100" class="firefly-svg">
            <!-- 萤火虫身体 -->
            <ellipse cx="50" cy="60" rx="8" ry="20" fill="#2d3748" class="firefly-body"/>

            <!-- 萤火虫头部 -->
            <circle cx="50" cy="35" r="12" fill="#4a5568" class="firefly-head"/>

            <!-- 萤火虫眼睛 -->
            <circle cx="46" cy="32" r="2" fill="#ffffff"/>
            <circle cx="54" cy="32" r="2" fill="#ffffff"/>
            <circle cx="46" cy="32" r="1" fill="#000000"/>
            <circle cx="54" cy="32" r="1" fill="#000000"/>

            <!-- 萤火虫触角 -->
            <line x1="45" y1="25" x2="42" y2="20" stroke="#4a5568" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="55" y1="25" x2="58" y2="20" stroke="#4a5568" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="42" cy="20" r="1.5" fill="#4a5568"/>
            <circle cx="58" cy="20" r="1.5" fill="#4a5568"/>

            <!-- 萤火虫翅膀 -->
            <ellipse cx="40" cy="45" rx="12" ry="6" fill="#e2e8f0" opacity="0.7" class="wing-left"/>
            <ellipse cx="60" cy="45" rx="12" ry="6" fill="#e2e8f0" opacity="0.7" class="wing-right"/>

            <!-- 萤火虫发光部分 -->
            <ellipse cx="50" cy="70" rx="6" ry="8" fill="#fbbf24" class="glow-body">
              <animate attributeName="opacity" values="0.6;1;0.6" dur="2s" repeatCount="indefinite"/>
            </ellipse>

            <!-- 发光效果 -->
            <ellipse cx="50" cy="70" rx="10" ry="12" fill="#fbbf24" opacity="0.3" class="glow-outer">
              <animate attributeName="opacity" values="0.1;0.4;0.1" dur="2s" repeatCount="indefinite"/>
            </ellipse>
            <ellipse cx="50" cy="70" rx="15" ry="18" fill="#fbbf24" opacity="0.1" class="glow-far">
              <animate attributeName="opacity" values="0.05;0.2;0.05" dur="2s" repeatCount="indefinite"/>
            </ellipse>
          </svg>
        </div>

        <!-- 标题 -->
        <h3 class="contact-title">联系开发者</h3>

        <!-- 描述 -->
        <p class="contact-desc">
          如果您在使用过程中遇到问题，或有功能建议，欢迎联系我！
        </p>

        <!-- 微信信息 -->
        <div class="wechat-info">
          <div class="wechat-label">
            <el-icon class="wechat-icon"><ChatDotRound /></el-icon>
            <span>微信号</span>
          </div>
          <div class="wechat-id-container">
            <span class="wechat-id">glowxq</span>
            <el-button
              size="small"
              type="primary"
              :icon="CopyDocument"
              @click="copyWechatId"
              class="copy-btn"
            >
              复制
            </el-button>
          </div>
        </div>

        <!-- 额外信息 -->
        <div class="extra-info">
          <p class="tip">
            <el-icon><InfoFilled /></el-icon>
            添加微信时请备注：网络监听器
          </p>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Close,
  ChatDotRound,
  CopyDocument,
  InfoFilled
} from '@element-plus/icons-vue'
import { copyToClipboard } from '@/utils'

// Props
interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()

// Emits
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

// 响应式数据
const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

// 方法
const handleClose = () => {
  visible.value = false
}

const copyWechatId = async () => {
  const success = await copyToClipboard('glowxq')
  if (success) {
    ElMessage.success('微信号已复制到剪贴板')
  } else {
    ElMessage.error('复制失败，请手动复制：glowxq')
  }
}

// 生成萤火虫样式
const getFireflyStyle = (index: number) => {
  const positions = [
    { left: '10%', top: '20%', delay: '0s' },
    { left: '80%', top: '15%', delay: '0.5s' },
    { left: '15%', top: '70%', delay: '1s' },
    { left: '85%', top: '75%', delay: '1.5s' },
    { left: '30%', top: '10%', delay: '2s' },
    { left: '70%', top: '85%', delay: '2.5s' },
    { left: '5%', top: '50%', delay: '3s' },
    { left: '90%', top: '45%', delay: '3.5s' }
  ]

  const pos = positions[index - 1] || positions[0]

  return {
    left: pos.left,
    top: pos.top,
    animationDelay: pos.delay
  }
}
</script>

<style lang="scss" scoped>
.contact-dialog {
  :deep(.el-dialog) {
    background: var(--gradient-dark);
    border-radius: var(--radius-xl);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  :deep(.el-dialog__header) {
    display: none;
  }

  :deep(.el-dialog__body) {
    padding: 0;
  }
}

.contact-content {
  position: relative;
  padding: var(--spacing-xl) var(--spacing-lg);
  color: #fff;

  .close-btn {
    position: absolute;
    top: var(--spacing-md);
    right: var(--spacing-md);
    color: rgba(255, 255, 255, 0.6);
    transition: var(--transition-base);

    &:hover {
      color: #fff;
      background: rgba(255, 255, 255, 0.1);
    }
  }
}

.main-content {
  text-align: center;

  .firefly-icon {
    margin-bottom: var(--spacing-lg);
  }

  .contact-title {
    font-size: var(--font-2xl);
    font-weight: 600;
    margin: 0 0 var(--spacing-md) 0;
    color: #fff;
  }

  .contact-desc {
    font-size: var(--font-lg);
    color: rgba(255, 255, 255, 0.8);
    margin: 0 0 var(--spacing-xl) 0;
  }

  .wechat-info {
    background: rgba(255, 255, 255, 0.08);
    border-radius: var(--radius-lg);
    padding: var(--spacing-lg);
    margin-bottom: var(--spacing-lg);
    border: 1px solid rgba(255, 255, 255, 0.1);

    .wechat-label {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacing-sm);
      margin-bottom: var(--spacing-md);
      font-size: var(--font-lg);
      font-weight: 500;
      color: var(--color-success);
    }

    .wechat-id-container {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacing-md);

      .wechat-id {
        font-size: var(--font-xl);
        font-weight: 600;
        color: var(--color-warning);
        font-family: monospace;
        background: rgba(251, 191, 36, 0.15);
        padding: var(--spacing-sm) var(--spacing-md);
        border-radius: var(--radius-md);
      }

      .copy-btn {
        background: var(--color-success);
        border: none;
        border-radius: var(--radius-md);
        padding: var(--spacing-sm) var(--spacing-md);
        transition: var(--transition-base);

        &:hover {
          background: var(--color-success-hover);
        }
      }
    }
  }

  .extra-info {
    .tip {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacing-sm);
      font-size: var(--font-sm);
      color: rgba(255, 255, 255, 0.6);
      margin: 0;

      .el-icon {
        color: var(--color-warning);
      }
    }
  }
}
</style>
