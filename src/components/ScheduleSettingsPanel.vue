<template>
  <div class="settings-panel">
    <v-select
      class="mb-4"
      label="보기 모드"
      :items="calendarViewOptions"
      item-title="title"
      item-value="value"
      variant="outlined"
      hide-details
      v-model="calendarViewProxy"
    ></v-select>
    <v-form>
      <div class="all-row">
        <v-checkbox
          label="전체"
          v-model="allStellarCheckedProxy"
          density="compact"
          hide-details
        ></v-checkbox>
        <FilterSaveButton :clickFuncSuper="saveFilter" />
      </div>
      <div
        v-for="group in stellarGroups"
        :key="group.label"
        class="stellar-group"
        role="group"
        :aria-label="group.label"
      >
        <v-checkbox
          class="group-checkbox"
          :label="group.label"
          :model-value="group.isAllChecked"
          :indeterminate="group.isPartlyChecked"
          density="compact"
          hide-details
          @update:model-value="checked => setGroupChecked(group, checked)"
        ></v-checkbox>
        <div
          class="stellar-checkboxes"
          :class="{ 'stellar-checkboxes--two-columns': columns === 2 }"
        >
          <v-checkbox
            v-for="stellar in group.stellars"
            :key="stellar.id"
            v-model="stellarIdsProxy"
            :value="stellar.id"
            hide-details="auto"
            density="compact"
            :color="`#${stellar.personalColor}`"
          >
            <template v-slot:label>
              <span
                class="filter-label"
                :class="{ graduated: stellar.isGraduated }"
              >
                <span v-emoji class="emoji-span">{{ stellar?.emoji ?? '' }}</span>
                <span class="name-span">{{ stellar.nameKor }}</span>
                <span v-if="stellar.isGraduated && stellar.generation === 0">(퇴사자)</span>
              </span>
            </template>
          </v-checkbox>
        </div>
      </div>
    </v-form>
  </div>
</template>

<script>
import FilterSaveButton from '@/components/FilterSaveButton.vue';
import { getStellarGroupLabel } from '@/utils/common';

export default {
  name: 'ScheduleSettingsPanel',
  components: {
    FilterSaveButton,
  },
  props: {
    calendarView: {
      type: String,
      required: true,
    },
    calendarViewOptions: {
      type: Array,
      required: true,
    },
    stellars: {
      type: Array,
      required: true,
    },
    stellarIds: {
      type: Array,
      required: true,
    },
    allStellarChecked: {
      type: Boolean,
      required: true,
    },
    saveFilter: {
      type: Function,
      required: true,
    },
    // Number of columns of the stellar checkboxes (2 on small screens to fit more without scrolling)
    columns: {
      type: Number,
      default: 1,
    },
  },
  emits: ['update:calendarView', 'update:stellarIds', 'update:allStellarChecked'],
  methods: {
    setGroupChecked(group, checked) {
      const groupIds = new Set(group.stellars.map(s => s.id));
      const otherIds = this.stellarIds.filter(id => !groupIds.has(id));
      this.stellarIdsProxy = checked ? [...otherIds, ...groupIds] : otherIds;
    },
  },
  computed: {
    // Groups in the order of the (already sorted) stellars
    stellarGroups() {
      const stellarsByLabel = new Map();
      for (const stellar of this.stellars) {
        const label = getStellarGroupLabel(stellar);
        if (!stellarsByLabel.has(label)) stellarsByLabel.set(label, []);
        stellarsByLabel.get(label).push(stellar);
      }

      const checkedIds = new Set(this.stellarIds);
      return [...stellarsByLabel].map(([label, stellars]) => {
        const checkedCount = stellars.filter(s => checkedIds.has(s.id)).length;
        return {
          label,
          stellars,
          isAllChecked: checkedCount === stellars.length,
          isPartlyChecked: checkedCount > 0 && checkedCount < stellars.length,
        };
      });
    },
    calendarViewProxy: {
      get() {
        return this.calendarView;
      },
      set(value) {
        this.$emit('update:calendarView', value);
      },
    },
    stellarIdsProxy: {
      get() {
        return this.stellarIds;
      },
      set(value) {
        this.$emit('update:stellarIds', value);
      },
    },
    allStellarCheckedProxy: {
      get() {
        return this.allStellarChecked;
      },
      set(value) {
        this.$emit('update:allStellarChecked', value);
      },
    },
  },
};
</script>

<style scoped>
.settings-panel {
  padding: 16px;
}

/* "전체" and the save button share a row to save height in the bottom sheet */
.all-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.stellar-group {
  border-top: 1px solid rgba(0, 0, 0, 0.12);
}

.group-checkbox :deep(.v-label) {
  color: #000;
  font-weight: 700;
  opacity: 1;
}

/*
 * Two columns at most; one column when a column would be narrower than 155px
 * (e.g. 320px wide screens with display zoom), so that names are not broken into lines
 */
.stellar-checkboxes--two-columns {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(max(155px, calc((100% - 4px) / 2)), 1fr));
  column-gap: 4px;
}

.filter-label {
  word-break: keep-all;
  color: #000;
}

.filter-label.graduated {
  color: #888;
}

.emoji-span {
  margin: 0 1px;
}

.name-span {
  vertical-align: middle;
  margin-left: 3px;
}
</style>

