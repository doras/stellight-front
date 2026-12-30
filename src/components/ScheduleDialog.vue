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
              md="6"
              lg="6"
              xl="6"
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
              md="6"
              lg="6"
              xl="6"
            >
              <DatePicker
                v-model.string="date"
                :mode="isTimeNotFixed ? 'date' : 'dateTime'"
                is24hr
                :rules="datepickerRules"
                is-required
                :masks="masks"
                hide-time-header
              >
                <template v-slot="{ inputValue, inputEvents }">
                  <v-text-field
                    label="방송 시작 일시*"
                    persistent-placeholder
                    placeholder="ex) 2023.02.14 19:00"
                    :model-value="inputValue"
                    v-on="toTextFieldEvents(inputEvents)"
                  ></v-text-field>
                </template>
            </DatePicker>
            </v-col>
            <v-col cols="12">
              <v-text-field
                v-model="title"
                label="제목*"
                placeholder="ex) 노래방송, OO게임 합방(XX님, YY님), etc."
                :counter="titleMaxBytes"
                :counter-value="getUTF8Length"
                :rules="titleRules"
                :hint="titleHint"
                persistent-hint
              ></v-text-field>
            </v-col>
            <v-col cols="12">
              <v-text-field 
                v-model="remark"
                label="비고"
                placeholder="ex) 컨텐츠 미정, 7~9시 사이 예정, etc."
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
import { getUTF8Length, requiredRule, maxBytesRuleFactory, formatDateTime, findStellar, nowInScheduleZone } from "@/utils/common";
import { SCHEDULES_API_URL } from "@/utils/consts";
import { DateTime } from "luxon";
import { DatePicker } from "v-calendar";

const titleMaxBytes = 255,
    remarkMaxBytes = 500;

const DAY_OFF_TITLE = "휴방";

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
    return {
      mode: this.schedule ? "modify" : "create",
      stellar: this.schedule ? findStellar(this.stellars, this.schedule.stellarId) : null,
      isTimeNotFixed: this.schedule ? !this.schedule.isFixedTime : false,
      isDayOff: this.schedule ? this.schedule.isDayOff : false,
      beforeDayOff: null, // The values changed by checking "휴방", to restore them when it is unchecked
      // Default to now in Korean time, the time zone of the schedules (not the device's)
      date: this.schedule ? this.schedule.startDateTime : formatDateTime(nowInScheduleZone()),
      title: this.schedule ? this.schedule.title : "",
      remark: this.schedule ? this.schedule.remark : "",
      masks: {
          title: "YYYY년 MMM",
          weekdays: "WWW",
          modelValue: "YYYY-MM-DDTHH:mm:00",
      },
      datepickerRules:  {
        minutes: { interval : 5 },
      },
      dateRules: [
        requiredRule,
      ],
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
          if (!data.valid || !confirm("저장하시겠습니까?")) return;
          this.$axios.post(SCHEDULES_API_URL, {
            stellarId: this.stellar,
            isFixedTime: !this.isTimeNotFixed,
            isDayOff: this.isDayOff,
            startDateTime: formatDateTime(DateTime.fromISO(this.date)),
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
          if (!data.valid || !confirm("수정하시겠습니까?")) return;
          this.$axios.put(`${SCHEDULES_API_URL}/${this.schedule.id}`, {
            isFixedTime: !this.isTimeNotFixed,
            isDayOff: this.isDayOff,
            startDateTime: formatDateTime(DateTime.fromISO(this.date)),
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
</style>
