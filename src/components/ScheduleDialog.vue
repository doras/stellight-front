<template>
  <v-card
    :class="{ 'schedule-dialog--dragging': isDragging }"
    @pointerdown="onPointerDown"
  >
    <v-card-title class="py-4">
      <span class="text-h5">스케줄 {{ mode === "modify" ? "수정" : "추가" }}</span>
    </v-card-title>
    <v-card-text class="py-12">
      <v-alert
        style="margin-bottom: 32px;"
        color="error"
        icon="$error"
        :text="errorMsg"
        v-if="isError"
      ></v-alert>
      <v-form ref="form">
        <v-container>
          <v-row>
            <v-col cols="12">
              <v-select
                label="스텔라 선택*"
                v-model="stellar"
                :items="validStellars"
                item-title="nameKor"
                item-value="id"
                :rules="[requiredRule]"
                :disabled="mode === 'modify'"
              ></v-select>
            </v-col>
            <v-col
              cols="12"
              class="d-flex ga-4"
            >
              <!-- A day off has no fixed time, so "시간 미정" stays on while "휴방" is checked -->
              <v-checkbox
                label="휴방"
                v-model="isDayOff"
                density="compact"
                @update:model-value="onDayOffChange"
              ></v-checkbox>
              <v-checkbox 
                label="시간 미정" 
                v-model="isTimeNotFixed"
                :disabled="isDayOff"
                density="compact"
              ></v-checkbox>
            </v-col>
            <v-col
              cols="12"
              sm="5"
            >
              <DatePicker
                v-model.string="day"
                mode="date"
                is-required
                :masks="masks"
              >
                <template v-slot="{ inputValue, inputEvents }">
                  <v-text-field
                    label="날짜*"
                    persistent-placeholder
                    placeholder="ex) 2023.02.14"
                    :model-value="inputValue"
                    v-on="toTextFieldEvents(inputEvents)"
                  ></v-text-field>
                </template>
              </DatePicker>
            </v-col>
            <v-col
              cols="12"
              sm="7"
            >
              <div class="start-time">
                <div
                  class="start-time__box"
                  @focusin="focusedTime = 'start'"
                  @focusout="onTimeFocusOut"
                >
                  <v-combobox
                    label="시작 시간*"
                    persistent-placeholder
                    :placeholder="isTimeNotFixed ? undefined : 'ex) 16:00'"
                    :model-value="isTimeNotFixed ? null : startTime || null"
                    :items="startTimeItems"
                    :disabled="isTimeNotFixed"
                    :menu-icon="isWindowOpen ? '' : undefined"
                    :menu-props="timeMenuProps"
                    :error="!!startError && timeError === startError"
                    hide-details
                    @update:model-value="startTime = $event ?? ''"
                  ></v-combobox>
                </div>
                <template v-if="isWindowOpen">
                  <span>~</span>
                  <div
                    ref="untilBox"
                    class="start-time__box"
                    @focusin="focusedTime = 'until'"
                    @focusout="onTimeFocusOut"
                  >
                    <v-combobox
                      persistent-placeholder
                      placeholder="ex) 17:00"
                      :model-value="until || null"
                      :items="untilItems"
                      menu-icon=""
                      :menu-props="timeMenuProps"
                      :error="!!untilError && timeError === untilError"
                      hide-details
                      @update:model-value="onUntilInput"
                    >
                      <template #label>
                        <span class="d-sr-only">시작 시간 범위의 끝</span>
                      </template>
                    </v-combobox>
                  </div>
                </template>
              </div>
              <div
                v-if="!isTimeNotFixed || untilNotice"
                class="start-time__footer"
              >
                <span
                  role="status"
                  :class="timeError ? 'text-error' : 'text-medium-emphasis'"
                >{{ timeError || untilNotice }}</span>
                <v-btn
                  v-if="!isTimeNotFixed"
                  variant="text"
                  size="small"
                  color="primary"
                  @click="toggleWindow"
                >
                  {{ isWindowOpen ? "범위 취소" : "+ 범위" }}
                </v-btn>
              </div>
            </v-col>
            <v-col cols="12">
              <v-text-field
                ref="title"
                v-model="title"
                label="제목*"
                placeholder="ex) 노래방송, OO게임 합방(XX님, YY님), etc."
                :counter="titleMaxBytes"
                :counter-value="getUTF8Length"
                :rules="titleRules"
                :hint="titleHint"
                persistent-hint
              ></v-text-field>
              <div
                v-if="movedTitlePrefix"
                role="status"
                class="moved-prefix-notice"
              >
                <span>'{{ movedTitlePrefix.trim() }}'을 시작 시간으로 옮겼습니다.</span>
                <v-btn
                  variant="outlined"
                  size="small"
                  color="primary"
                  @click="keepTitlePrefix"
                >
                  되돌리기
                </v-btn>
              </div>
            </v-col>
            <v-col cols="12">
              <v-text-field 
                v-model="remark"
                label="비고"
                placeholder="ex) 컨텐츠 미정, etc."
                :counter="remarkMaxBytes"
                :counter-value="getUTF8Length"
                :rules="remarkRules"
              ></v-text-field>
            </v-col>
          </v-row>
        </v-container>
      </v-form>
      <small>*는 필수 값입니다.</small>
    </v-card-text>
    <v-card-actions>
      <v-spacer></v-spacer>
      <v-btn
        variant="text"
        @click="closeDialog"
      >
        취소
      </v-btn>
      <span v-if="mode === 'create'">
        <v-btn
          color="blue-darken-1"
          variant="text"
          @click="save"
        >
          저장
        </v-btn>
      </span>
      <span v-else>
        <v-btn
          color="red-darken-1"
          variant="text"
          @click="remove"
        >
          삭제
        </v-btn>
        <v-btn
          color="blue-darken-1"
          variant="text"
          @click="modify"
        >
          수정
        </v-btn>
      </span>
    </v-card-actions>
  </v-card>
</template>

<script>
import {
  MAX_START_WINDOW_HOURS,
  findStellar,
  formatDateTime,
  getStartWindowEnd,
  getStartWindowError,
  getUTF8Length,
  maxBytesRuleFactory,
  nowInScheduleZone,
  parseScheduleDate,
  parseTime,
  requiredRule,
  splitTitleTimePrefix,
} from "@/utils/common";
import { SCHEDULES_API_URL } from "@/utils/consts";
import { DateTime } from "luxon";
import { DatePicker } from "v-calendar";

const titleMaxBytes = 255,
    remarkMaxBytes = 500;

const TIME_STEP_MINUTES = 5;

const DAY_OFF_TITLE = "휴방";

// The times ("HH:mm") after the given one, in steps
function getTimeItems(start, hours) {
  const count = hours * 60 / TIME_STEP_MINUTES;
  return Array.from({ length: count }, (_, i) =>
    start.plus({ minutes: (i + 1) * TIME_STEP_MINUTES }).toFormat("HH:mm"));
}

// From 00:00 to 23:55
const START_TIME_ITEMS = getTimeItems(DateTime.utc(2000).minus({ minutes: TIME_STEP_MINUTES }), 24);

// Now in Korean time, the time zone of the schedules (not the device's), rounded to the time steps
function getDefaultStart() {
  const step = TIME_STEP_MINUTES * 60 * 1000;
  const now = nowInScheduleZone();
  return formatDateTime(now.plus(Math.round(now.toMillis() / step) * step - now.toMillis()));
}

// The API returns its own error messages (404, 422) as a plain string, and the others as Spring's JSON error.
// There is no response on a network error, and a proxy may answer with an HTML page.
function getErrorMessage(error) {
  const data = error.response?.data;
  const message = typeof data === "string" && !data.trim().startsWith("<") ? data : data?.message;
  return message || "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

export default {
  props: ["stellars", "schedule"],
  emits: ["close", "saved", "modified", "removed"],
  data() {
    const startDateTime = this.schedule ? this.schedule.startDateTime : getDefaultStart();
    const startDateTimeUntil = this.schedule?.startDateTimeUntil;
    return {
      mode: this.schedule ? "modify" : "create",
      stellar: this.schedule ? findStellar(this.stellars, this.schedule.stellarId) : null,
      isTimeNotFixed: this.schedule ? !this.schedule.isFixedTime : false,
      isDayOff: this.schedule ? this.schedule.isDayOff : false,
      beforeDayOff: null, // The values changed by checking "휴방", to restore them when it is unchecked
      day: startDateTime.substring(0, 10),
      startTime: startDateTime.substring(11, 16), // As typed: "HH:mm" when valid
      startTimeItems: START_TIME_ITEMS,
      // Without the opening animation: the items are measured during it, so the list opened hours away from the selected time
      timeMenuProps: { transition: false },
      focusedTime: null, // "start" or "until"
      isWindowOpen: !!startDateTimeUntil,
      // The end of the expected start window, as typed: "HH:mm" when valid, "" when not set
      until: startDateTimeUntil?.substring(11, 16) ?? "",
      // The window was already in the schedule when the dialog opened, and was not edited since
      isUntilLoaded: !!startDateTimeUntil,
      clearedUntil: null, // The window end cleared by "시간 미정", to restore it when it is unchecked
      untilNotice: "", // Tells why the window end was cleared
      movedTitlePrefix: "", // The title prefix moved to the window end, to put it back on request
      isTitlePrefixKept: false,
      title: this.schedule ? this.schedule.title : "",
      remark: this.schedule ? this.schedule.remark : "",
      masks: {
          title: "YYYY년 MMM",
          weekdays: "WWW",
          modelValue: "YYYY-MM-DD",
      },
      titleMaxBytes,
      titleRules: [
        requiredRule,
        maxBytesRuleFactory(titleMaxBytes, "제목"),
      ],
      remarkMaxBytes,
      remarkRules: [
        maxBytesRuleFactory(remarkMaxBytes, "비고"),
      ],
      isError: false,
      errorMsg: null,
      isDragging: false,
    }
  },
  created() {
    // A prefix left in the title after the start time was updated is not a window anymore: leave it,
    // or the form would open with an error and block unrelated edits
    const prefix = splitTitleTimePrefix(this.title);
    if (prefix && getStartWindowError(this.date, prefix.time)) this.isTitlePrefixKept = true;
    if (this.moveTitlePrefix()) this.isUntilLoaded = this.mode === "modify";
  },
  watch: {
    date: "onDateChange",
    // After the DOM update, to read and restore the caret in the title
    title: { handler: "moveTitlePrefixWhileTyping", flush: "post" },
    isTimeNotFixed: ["onTimeNotFixedChange", { handler: "moveTitlePrefixWhileTyping", flush: "post" }],
  },
  beforeUnmount() {
    this.stopDragging();
  },
  methods: {
    // While the mouse is held down in the dialog (e.g. selecting a long title), see the style below
    onPointerDown(event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      this.isDragging = true;
      window.addEventListener("pointerup", this.stopDragging);
      window.addEventListener("pointercancel", this.stopDragging);
      // The pointerup is lost when the button is released in another window (e.g. after Alt+Tab)
      window.addEventListener("blur", this.stopDragging);
    },
    stopDragging() {
      this.isDragging = false;
      window.removeEventListener("pointerup", this.stopDragging);
      window.removeEventListener("pointercancel", this.stopDragging);
      window.removeEventListener("blur", this.stopDragging);
    },
    // v-calendar reads the typed text from event.currentTarget of a native input, but v-text-field
    // listens to these events on its root element, so pass the text the way v-calendar expects it
    toTextFieldEvents({ input, ...inputEvents }) {
      return {
        ...inputEvents,
        "update:modelValue": value => input({ currentTarget: { value } }),
        change: event => inputEvents.change({ currentTarget: event.target }),
      };
    },
    // Returns whether the prefix was moved
    moveTitlePrefix() {
      if (this.until || this.isTimeNotFixed || this.isTitlePrefixKept) return false;
      const split = splitTitleTimePrefix(this.title);
      if (!split) return false;
      this.title = split.rest;
      this.until = split.time;
      this.isWindowOpen = true;
      this.untilNotice = "";
      this.isUntilLoaded = false;
      this.movedTitlePrefix = split.prefix;
      return true;
    },
    async moveTitlePrefixWhileTyping() {
      const input = this.$refs.title.$el.querySelector("input");
      const caret = input.selectionStart;
      if (!this.moveTitlePrefix() || document.activeElement !== input) return;
      const newCaret = Math.max(0, caret - this.movedTitlePrefix.length);
      await this.$nextTick();
      input.setSelectionRange(newCaret, newCaret);
    },
    keepTitlePrefix() {
      this.isTitlePrefixKept = true;
      this.title = this.movedTitlePrefix + this.title;
      this.clearUntil();
    },
    async toggleWindow() {
      if (this.isWindowOpen) {
        this.clearUntil();
        return;
      }
      this.isWindowOpen = true;
      this.untilNotice = "";
      await this.$nextTick();
      this.$refs.untilBox.querySelector("input").focus();
    },
    onUntilInput(value) {
      this.until = value ?? "";
      this.isUntilLoaded = false;
      this.untilNotice = "";
      this.movedTitlePrefix = "";
    },
    onTimeFocusOut() {
      this.focusedTime = null;
      this.startTime = parseTime(this.startTime) ?? this.startTime.trim();
      this.until = parseTime(this.until) ?? this.until.trim();
    },
    clearUntil(notice = "") {
      this.untilNotice = notice;
      this.isWindowOpen = false;
      this.until = "";
      this.isUntilLoaded = false;
      this.movedTitlePrefix = "";
    },
    // Usually the stream has started and the editor enters the actual start time, so the loaded window is over
    onDateChange(date) {
      if (!date || date === this.schedule?.startDateTime) return;
      // Already cleared by "시간 미정": do not bring it back when that is unchecked
      const until = this.clearedUntil?.isLoaded ? this.clearedUntil.until : this.isUntilLoaded && this.until;
      if (!until) return;
      this.clearUntil(`날짜나 시간을 바꿔서 범위(~ ${until})를 초기화했습니다.`);
      this.clearedUntil = null;
    },
    // Also called when "휴방" is changed, since it turns "시간 미정" on and off
    // No notice is needed: the input is disabled at the same time, and the value comes back when it is unchecked
    onTimeNotFixedChange(isTimeNotFixed) {
      if (isTimeNotFixed) {
        if (!this.until) {
          this.isWindowOpen = false;
          return;
        }
        this.clearedUntil = {
          until: this.until,
          isLoaded: this.isUntilLoaded,
          movedTitlePrefix: this.movedTitlePrefix,
        };
        this.clearUntil();
      } else if (this.clearedUntil) {
        this.until = this.clearedUntil.until;
        this.isWindowOpen = true;
        this.isUntilLoaded = this.clearedUntil.isLoaded;
        this.movedTitlePrefix = this.clearedUntil.movedTitlePrefix;
        this.clearedUntil = null;
      }
    },
    onDayOffChange(isDayOff) {
      if (isDayOff) {
        const isTitleFilled = !this.title.trim();
        this.beforeDayOff = { isTimeNotFixed: this.isTimeNotFixed, isTitleFilled };
        this.isTimeNotFixed = true;
        if (isTitleFilled) this.title = DAY_OFF_TITLE;
      } else if (this.beforeDayOff) {
        this.isTimeNotFixed = this.beforeDayOff.isTimeNotFixed;
        // Keep the title if it was edited after being filled in
        if (this.beforeDayOff.isTitleFilled && this.title === DAY_OFF_TITLE) this.title = "";
        this.beforeDayOff = null;
      }
    },
    closeDialog() {
      this.$emit("close");
    },
    getUTF8Length,
    requiredRule,
    save() {
      this.$refs.form.validate()
        .then(data => {
          if (!data.valid || this.startError || this.untilError || !confirm("저장하시겠습니까?")) return;
          this.$axios.post(SCHEDULES_API_URL, {
            stellarId: this.stellar,
            isFixedTime: !this.isTimeNotFixed,
            isDayOff: this.isDayOff,
            startDateTime: formatDateTime(DateTime.fromISO(this.date)),
            startDateTimeUntil: this.startDateTimeUntil,
            title: this.title,
            remark: this.remark,
          })
            .then(() => {
              this.$emit("saved");
            })
            .catch(error => {
              this.noticeError(getErrorMessage(error));
            });
        })
        .catch(error => console.error(error));
    },
    modify() {
      this.$refs.form.validate()
        .then(data => {
          if (!data.valid || this.startError || this.untilError || !confirm("수정하시겠습니까?")) return;
          this.$axios.put(`${SCHEDULES_API_URL}/${this.schedule.id}`, {
            isFixedTime: !this.isTimeNotFixed,
            isDayOff: this.isDayOff,
            startDateTime: formatDateTime(DateTime.fromISO(this.date)),
            startDateTimeUntil: this.startDateTimeUntil,
            title: this.title,
            remark: this.remark,
          })
            .then(() => {
              this.$emit("modified");
            })
            .catch(error => {
              this.noticeError(getErrorMessage(error));
            });
        })
        .catch(error => console.error(error));
    },
    remove() {
      if (!confirm("삭제하시겠습니까?")) return;
      this.$axios.delete(`${SCHEDULES_API_URL}/${this.schedule.id}`)
        .then(() => {
          this.$emit("removed");
        })
        .catch(error => {
          this.noticeError(getErrorMessage(error));
        });
    },
    noticeError(errorMsg) {
      this.isError = true;
      this.errorMsg = errorMsg;
    },
  },
  computed: {
    // The start as an ISO date-time, or null while the time is not valid. The time is ignored with "시간 미정".
    date() {
      const time = parseTime(this.startTime) ?? (this.isTimeNotFixed ? "00:00" : null);
      return time && `${this.day}T${time}:00`;
    },
    startError() {
      if (this.isTimeNotFixed) return "";
      if (!this.startTime) return "시작 시간을 입력해 주세요.";
      return parseTime(this.startTime) ? "" : "16:00처럼 입력해 주세요.";
    },
    untilError() {
      if (!this.until) return "";
      const time = parseTime(this.until);
      if (!time) return "17:00처럼 입력해 주세요.";
      return this.date ? getStartWindowError(this.date, time) ?? "" : "";
    },
    // The error to show. Does not complain about a time that is still being typed.
    timeError() {
      if (this.startError && this.focusedTime !== "start") return this.startError;
      return this.focusedTime === "until" && !parseTime(this.until) ? "" : this.untilError;
    },
    startDateTimeUntil() {
      return this.date && this.until && !this.untilError
        ? formatDateTime(getStartWindowEnd(this.date, parseTime(this.until)))
        : null;
    },
    untilItems() {
      return this.date ? getTimeItems(parseScheduleDate(this.date), MAX_START_WINDOW_HOURS) : [];
    },
    // Only suggests: a title like "휴방 or 짧방" may be intended, so the checkbox is not changed automatically
    titleHint() {
      return !this.isDayOff && this.title.trim().startsWith(DAY_OFF_TITLE)
        ? "확정된 휴방이라면 '휴방'을 체크해 주세요."
        : "";
    },
    validStellars() {
      return this.stellars.filter(e => e.isGraduated === false);
    },
  },
  components: { DatePicker },
}
</script>

<style>
/*
  Chrome extends a text selection in an input differently when the pointer leaves the dialog for the scrim:
  instead of sticking to the end of the text, it jumps back by some characters at the dialog's edge.
  So while dragging, the dialog's content covers the whole screen with a transparent area, keeping the pointer "inside" it.
  Only while dragging, since the area would also catch the clicks on the scrim that close the dialog.
*/
.v-overlay__content:has(> .schedule-dialog--dragging)::before {
  content: "";
  position: absolute;
  inset: -100vmax;
  z-index: -1;
}

.start-time {
  display: flex;
  align-items: center;
  gap: 8px;
}

.start-time__box {
  flex: 1 1 0;
  min-width: 0;
}

/* Room for the label when two boxes share a narrow screen */
@media (max-width: 400px) {
  .start-time__box .v-field {
    --v-field-padding-start: 12px;
    --v-field-padding-end: 4px;
  }

  .start-time__box .v-label.v-field-label {
    max-width: 100%;
  }
}

.start-time__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0 8px;
  min-height: 28px;
  padding: 4px 0 0 16px;
  font-size: 0.75rem;
  line-height: 1.4;
  word-break: keep-all;
}

.start-time__footer > span {
  flex: 1 1 120px;
}

.moved-prefix-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px 12px;
  margin-top: 4px;
  padding: 8px 8px 8px 16px;
  border-radius: 4px;
  background-color: rgba(var(--v-theme-primary), 0.08);
  font-size: 0.875rem;
  line-height: 1.4;
  word-break: keep-all;
}

/* On narrow screens the button goes below the text instead of squeezing it */
.moved-prefix-notice > span {
  flex: 1 1 200px;
}

/* The default line height puts the Korean text 1px below the center of the small button */
.moved-prefix-notice .v-btn__content {
  line-height: 1;
}
</style>
