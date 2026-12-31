/* LUMORA Smart Home - MQTT WebSocket client */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const AI_WORKER_URL =
    "https://misty-darkness-eebf.zulfanilaon.workers.dev/";

  const TOPICS = {
    sensor: "smart/room01/sensor",
    status: "smart/room01/status",
    control: "smart/room01/control",
    automation: "smart/room01/automation",
    schedule: "smart/room01/schedule"
  };

  const deviceNames = [
    "ไฟห้องนั่งเล่น",
    "ไฟห้องนอน",
    "ไฟห้องครัว",
    "ไฟห้องน้ำ",
    "พัดลมห้องนั่งเล่น",
    "พัดลมห้องนอน",
    "พัดลมห้องครัว"
  ];

  const deviceIcons = [
    "☼", "☼", "☼", "☼", "✺", "✺", "✺"
  ];

  const roomDevices = {
    "room-living": [0, 4],
    "room-bedroom": [1, 5],
    "room-kitchen": [2, 6],
    "room-bathroom": [3]
  };

  let client = null;
  let deviceStates = Array(7).fill(false);
  let history = [];
  let schedules = [];
  let toastTimer;

  function toast(message) {
    const el = $("toast");
    if (!el) return;

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      el.classList.remove("show");
    }, 2600);
  }

  function setConnection(label, state = "waiting") {
    $("connectionLabel").textContent = label;
    $("formStatus").textContent = "สถานะ: " + label;

    const colors = {
      online: "#32d49a",
      waiting: "#f3b64d",
      offline: "#fb7185"
    };

    $("statusDot").style.background =
      colors[state] || colors.waiting;

    $("statusDot").style.boxShadow =
      state === "online"
        ? "0 0 10px #32d49a88"
        : "none";

    $("formStatus").style.color =
      colors[state] || colors.waiting;
  }

  function log(action, detail) {
    history.unshift({
      time: new Date(),
      action,
      detail
    });

    renderHistory();
  }

  function escapeHtml(value) {
    return String(value).replace(
      /[&<>"']/g,
      c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[c]
    );
  }

  function renderHistory() {
    const body = $("historyBody");

    if (!body) return;

    if (!history.length) {
      body.innerHTML =
        '<tr><td colspan="3" class="empty-row">ยังไม่มีประวัติการใช้งาน</td></tr>';
      return;
    }

    body.innerHTML = history.map(item => `
      <tr>
        <td>${item.time.toLocaleString("th-TH")}</td>
        <td>${escapeHtml(item.action)}</td>
        <td>${escapeHtml(item.detail)}</td>
      </tr>
    `).join("");
  }

  function renderDevices() {
    Object.entries(roomDevices).forEach(
      ([roomId, indexes]) => {
        const container = $(roomId);

        if (!container) return;

        container.innerHTML = indexes.map(i => `
          <div class="room-device-row">
            <div class="room-device-info">
              <span class="device-mini-icon">
                ${deviceIcons[i]}
              </span>

              <div>
                <strong>${deviceNames[i]}</strong>

                <small class="device-state">
                  ${deviceStates[i] ? "กำลังทำงาน" : "ปิดอยู่"}
                </small>
              </div>
            </div>

            <label class="switch">
              <input
                type="checkbox"
                data-device="${i}"
                ${deviceStates[i] ? "checked" : ""}
                aria-label="${deviceNames[i]}"
              >
              <span></span>
            </label>
          </div>
        `).join("");
      }
    );
  }

  function updateDeviceCount() {
    const active = deviceStates.filter(Boolean).length;

    $("deviceCount").innerHTML =
      `${active}<small> / 7</small>`;
  }

  function showPage(name) {
    const isChat = name === "ai-chat";

    document.querySelectorAll(".page").forEach(p => {
      p.classList.toggle(
        "active-page",
        p.id === `page-${name}`
      );
    });

    document.querySelectorAll(".nav-item").forEach(b => {
      b.classList.toggle(
        "active",
        b.dataset.page === (isChat ? "ai" : name)
      );
    });

    const titles = {
      dashboard: [
        "แดชบอร์ด",
        "ภาพรวมระบบบ้านอัจฉริยะของคุณ"
      ],
      devices: [
        "ควบคุมอุปกรณ์",
        "จัดการอุปกรณ์แยกตามห้อง"
      ],
      climate: [
        "อุณหภูมิและความชื้น",
        "ตรวจสอบเซนเซอร์และตั้งค่าระบบอัตโนมัติ"
      ],
      schedule: [
        "ตั้งเวลา",
        "กำหนดเวลาสั่งงานอุปกรณ์"
      ],
      history: [
        "ประวัติการใช้งาน",
        "ตรวจสอบรายการที่เกิดขึ้น"
      ],
      ai: [
        "AI ผู้ช่วย",
        "ผู้ช่วยอัจฉริยะสำหรับบ้านของคุณ"
      ],
      "ai-chat": [
        "สนทนากับ LUMORA AI",
        "พื้นที่สนทนาแบบเต็มหน้าจอ"
      ],
      settings: [
        "ตั้งค่า",
        "จัดการการเชื่อมต่อ MQTT"
      ]
    };

    $("pageTitle").textContent = titles[name][0];
    $("pageSubtitle").textContent = titles[name][1];

    document.querySelector(".app-shell")
      .classList.toggle("ai-chat-mode", isChat);

    $("sidebar").classList.remove("open");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

    if (isChat) {
      setTimeout(() => $("aiInput")?.focus(), 120);
    }
  }

  // ==============================
  // MOBILE NAVIGATION
  // ==============================

  const mobileNav = $("mobileBottomNav");

  if (mobileNav) {
    const sourceButtons = [
      ...document.querySelectorAll(".sidebar [data-page]")
    ];

    sourceButtons.forEach(source => {
      const clone = source.cloneNode(true);

      clone.addEventListener("click", () => {
        showPage(clone.dataset.page);
      });

      mobileNav.appendChild(clone);
    });
  }

  document.querySelectorAll(".sidebar [data-page]")
    .forEach(btn => {
      btn.addEventListener("click", () => {
        showPage(btn.dataset.page);
      });
    });

  document.querySelectorAll("[data-go]")
    .forEach(btn => {
      btn.addEventListener("click", () => {
        showPage(btn.dataset.go);
      });
    });

  $("mobileMenu").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });

  $("openAiChat")?.addEventListener("click", () => {
    showPage("ai-chat");
  });

  $("backToAi")?.addEventListener("click", () => {
    showPage("ai");
  });

  $("chatGoHome")?.addEventListener("click", () => {
    showPage("dashboard");
  });

  // ==============================
  // PUSH NOTIFICATION
  // ==============================

  const VAPID_PUBLIC_KEY =
    "BLW_09ZNkw7tTeRd383QmCiX9-t0WhVVfUcdxFNpqIWkl5jGaZaAo_QVsMZ8JTlDefSXqQ4ZWPrRl4diHqmkNJg";

  const PUSH_WORKER_URL = AI_WORKER_URL;

  let tempAlertArmed = true;

  function urlBase64ToUint8Array(base64String) {
    const padding =
      "=".repeat((4 - base64String.length % 4) % 4);

    const raw = atob(
      (base64String + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/")
    );

    return Uint8Array.from(
      [...raw].map(c => c.charCodeAt(0))
    );
  }

  function getPushPrefs() {
    try {
      return JSON.parse(
        localStorage.getItem("lumoraPushPrefs") || "{}"
      );
    } catch (_) {
      return {};
    }
  }

  function setPushStatus(message) {
    if ($("pushStatus")) {
      $("pushStatus").textContent = message;
    }
  }

  async function registerPush() {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      throw new Error(
        "เบราว์เซอร์นี้ยังไม่รองรับ Web Push"
      );
    }

    if (!window.isSecureContext) {
      throw new Error("ต้องเปิดแอปผ่าน HTTPS ก่อน");
    }

    const permission =
      await Notification.requestPermission();

    if (permission !== "granted") {
      throw new Error("ยังไม่ได้อนุญาตการแจ้งเตือน");
    }

    const registration =
      await navigator.serviceWorker.ready;

    let subscription =
      await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription =
        await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey:
            urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
    }

    const response = await fetch(
      PUSH_WORKER_URL + "subscribe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          subscription,
          prefs: getPushPrefs()
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "บันทึกการแจ้งเตือนไม่สำเร็จ"
      );
    }

    return true;
  }

  async function handleTemperaturePush(temp) {
    const prefs = getPushPrefs();
    const threshold = Number(prefs.threshold ?? 30);

    if (temp < threshold) {
      tempAlertArmed = true;
      return;
    }

    if (
      temp >= threshold &&
      tempAlertArmed &&
      prefs.enabled &&
      prefs.tempEnabled
    ) {
      tempAlertArmed = false;

      try {
        await fetch(PUSH_WORKER_URL + "event", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            type: "temperature",
            value: temp,
            threshold
          })
        });
      } catch (error) {
        console.warn(
          "ส่งเหตุการณ์อุณหภูมิไม่สำเร็จ",
          error
        );
      }
    }
  }

  function loadPushPrefs() {
    const prefs = getPushPrefs();

    if ($("pushEnabled")) {
      $("pushEnabled").checked = !!prefs.enabled;
    }

    if ($("pushThreshold")) {
      $("pushThreshold").value = prefs.threshold ?? 30;
    }

    if ($("pushTempEnabled")) {
      $("pushTempEnabled").checked =
        prefs.tempEnabled !== false;
    }

    if ($("pushConnectionEnabled")) {
      $("pushConnectionEnabled").checked =
        prefs.connectionEnabled !== false;
    }
  }

  $("savePushSettings")?.addEventListener(
    "click",
    async () => {
      const prefs = {
        enabled: $("pushEnabled").checked,
        threshold: Number($("pushThreshold").value),
        tempEnabled: $("pushTempEnabled").checked,
        connectionEnabled:
          $("pushConnectionEnabled").checked
      };

      if (
        !Number.isFinite(prefs.threshold) ||
        prefs.threshold < 10 ||
        prefs.threshold > 50
      ) {
        toast("กำหนดอุณหภูมิระหว่าง 10–50 °C");
        return;
      }

      localStorage.setItem(
        "lumoraPushPrefs",
        JSON.stringify(prefs)
      );

      if (prefs.enabled) {
        try {
          await registerPush();

          setPushStatus("เปิดรับการแจ้งเตือนแล้ว");
          toast("บันทึกการแจ้งเตือนแล้ว");
        } catch (error) {
          setPushStatus(error.message);
          toast(error.message);
        }
      } else {
        setPushStatus("ปิดการแจ้งเตือนบนอุปกรณ์นี้แล้ว");
        toast("บันทึกการตั้งค่าแล้ว");
      }
    }
  );

  loadPushPrefs();

  // ==============================
  // MQTT CONNECTION
  // ==============================

  function loadSettings() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("lumoraConnection") || "null"
      );

      if (!saved) return;

      $("brokerUrl").value = saved.url || "";
      $("brokerPort").value = saved.port || "8084";
      $("brokerPath").value = saved.path || "/mqtt";
      $("mqttUsername").value = saved.username || "";
      $("mqttPassword").value = saved.password || "";

    } catch (error) {
      console.warn("Cannot load saved settings", error);
    }
  }

  function buildBrokerUrl(raw, port, path) {
    let value = raw.trim();

    if (!/^wss?:\/\//i.test(value)) {
      value = "wss://" + value;
    }

    const parsed = new URL(value);

    if (!parsed.port) {
      parsed.port = String(port);
    }

    parsed.pathname =
      path.startsWith("/") ? path : "/" + path;

    parsed.search = "";
    parsed.hash = "";

    if (!["wss:", "ws:"].includes(parsed.protocol)) {
      throw new Error(
        "Broker URL ต้องขึ้นต้นด้วย wss:// หรือ ws://"
      );
    }

    return parsed.toString();
  }

  function disconnect(showMessage = true) {
    if (client) {
      const old = client;
      client = null;

      try {
        old.end(true);
      } catch (error) {
        console.warn(error);
      }
    }

    setConnection("ยกเลิกการเชื่อมต่อ", "offline");

    if (showMessage) {
      toast("ยกเลิกการเชื่อมต่อแล้ว");
    }
  }

  $("connectionForm").addEventListener(
    "submit",
    event => {
      event.preventDefault();

      if (typeof mqtt === "undefined") {
        setConnection("โหลด MQTT.js ไม่สำเร็จ", "offline");
        toast("ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
        return;
      }

      const raw = $("brokerUrl").value.trim();
      const port = $("brokerPort").value.trim();
      const path = $("brokerPath").value.trim();

      const username = $("mqttUsername").value.trim();
      const password = $("mqttPassword").value;

      if (!raw || !port || !username || !password) {
        toast("กรอกข้อมูลให้ครบก่อนเชื่อมต่อ");
        return;
      }

      let url;

      try {
        url = buildBrokerUrl(raw, port, path || "/mqtt");
      } catch (error) {
        toast(error.message);
        return;
      }

      disconnect(false);

      const config = {
        url: raw,
        port,
        path,
        username,
        password
      };

      try {
        localStorage.setItem(
          "lumoraConnection",
          JSON.stringify(config)
        );
      } catch (error) {
        console.warn("Cannot save settings", error);
      }

      setConnection("กำลังเชื่อมต่อ...", "waiting");

      $("connectBtn").disabled = true;
      $("connectBtn").textContent = "กำลังเชื่อมต่อ...";

      const clientId =
        "lumora_web_" + Math.random().toString(16).slice(2, 10);

      try {
        client = mqtt.connect(url, {
          clientId,
          username,
          password,
          clean: true,
          connectTimeout: 10000,
          reconnectPeriod: 3000,
          keepalive: 60
        });

        client.on("connect", () => {
          setConnection("เชื่อมต่อแล้ว", "online");
          toast("เชื่อมต่อ EMQX สำเร็จ");

          const automation = readAutomation();

          if (automation) {
            publishAutomation(automation);
          }

          client.subscribe(
            [TOPICS.sensor, TOPICS.status, TOPICS.schedule],
            err => {
              if (err) {
                console.error(err);
                toast("สมัครรับข้อมูลไม่สำเร็จ");
              } else {
                log(
                  "เชื่อมต่อ MQTT",
                  "รับข้อมูลเซนเซอร์และสถานะอุปกรณ์"
                );
              }
            }
          );

          $("connectBtn").disabled = false;
          $("connectBtn").textContent = "เชื่อมต่อ";
        });

        client.on("message", (topic, message) => {
          try {
            const data = JSON.parse(message.toString());

            if (topic === TOPICS.schedule) {
              if (
                Array.isArray(data) &&
                data.length <= 20 &&
                data.every(s =>
                  s &&
                  typeof s.time === "string" &&
                  /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s.time) &&
                  Number.isInteger(s.device) &&
                  s.device >= 0 &&
                  s.device < 7 &&
                  ["true", "false"].includes(s.action)
                )
              ) {
                schedules = data;

                try {
                  localStorage.setItem(
                    "lumoraSchedules",
                    JSON.stringify(schedules)
                  );
                } catch (error) {
                  console.warn("Cannot save schedule", error);
                }

                renderSchedules();
              }

              return;
            }

            if (topic === TOPICS.sensor) {
              const temp = Number(data.temp);
              const hum = Number(data.hum);

              if (Number.isFinite(temp)) {
                $("temperatureValue").innerHTML =
                  `${temp.toFixed(1)}<small>°C</small>`;

                $("sensorTemperature").innerHTML =
                  `${temp.toFixed(1)}<small>°C</small>`;

                $("temperatureHint").textContent =
                  "ได้รับข้อมูลจาก DHT22";

                handleTemperaturePush(temp);
              }

              if (Number.isFinite(hum)) {
                $("humidityValue").innerHTML =
                  `${hum.toFixed(1)}<small>%</small>`;

                $("sensorHumidity").innerHTML =
                  `${hum.toFixed(1)}<small>%</small>`;

                $("humidityHint").textContent =
                  "ได้รับข้อมูลจาก DHT22";
              }
            }

            if (topic === TOPICS.status) {
              if (Array.isArray(data.lights)) {
                data.lights.forEach((v, i) => {
                  if (i < 4) deviceStates[i] = !!v;
                });
              }

              if (Array.isArray(data.fans)) {
                data.fans.forEach((v, i) => {
                  if (i < 3) deviceStates[i + 4] = !!v;
                });
              }

              renderDevices();
              updateDeviceCount();
            }

          } catch (error) {
            console.error(
              "อ่านข้อมูล MQTT ไม่สำเร็จ:",
              error
            );
          }
        });

        client.on("reconnect", () => {
          setConnection("กำลังเชื่อมต่อใหม่...", "waiting");
        });

        client.on("offline", () => {
          setConnection("ออฟไลน์", "offline");
        });

        client.on("close", () => {
          if (client) {
            setConnection("การเชื่อมต่อขาดหาย", "offline");
          }
        });

        client.on("error", error => {
          console.error("MQTT:", error);

          setConnection(
            "เกิดข้อผิดพลาดในการเชื่อมต่อ",
            "offline"
          );

          $("connectBtn").disabled = false;
          $("connectBtn").textContent = "เชื่อมต่อ";
        });

      } catch (error) {
        console.error(error);

        setConnection("เชื่อมต่อไม่สำเร็จ", "offline");
        toast("ตรวจสอบข้อมูลการเชื่อมต่อ");

        $("connectBtn").disabled = false;
        $("connectBtn").textContent = "เชื่อมต่อ";
      }
    }
  );

  $("disconnectBtn").addEventListener("click", () => {
    disconnect();
  });

  // ==============================
  // DEVICE CONTROL
  // ==============================

  $("page-devices").addEventListener(
    "change",
    event => {
      const input = event.target.closest("[data-device]");

      if (!input) return;

      const channel = Number(input.dataset.device);
      const state = input.checked;

      if (!client || !client.connected) {
        input.checked = deviceStates[channel];
        toast("กรุณาเชื่อมต่อ MQTT ก่อน");
        return;
      }

      client.publish(
        TOPICS.control,
        JSON.stringify({ channel, state }),
        { qos: 0 },
        error => {
          if (error) {
            toast("ส่งคำสั่งไม่สำเร็จ");
            input.checked = deviceStates[channel];
            return;
          }

          deviceStates[channel] = state;

          renderDevices();
          updateDeviceCount();

          log(
            "ควบคุมอุปกรณ์",
            `${deviceNames[channel]}: ${state ? "เปิด" : "ปิด"}`
          );
        }
      );
    }
  );

  // ==============================
  // AUTOMATION SYSTEM
  // ==============================

  const autoFanChannels = [4, 5, 6];

  function readAutomation() {
    try {
      return JSON.parse(
        localStorage.getItem("lumoraAutomation") || "null"
      );
    } catch (_) {
      return null;
    }
  }

  function showAutomationStatus(setting) {
    const fans = setting.fans || autoFanChannels;

    const names = fans.map(
      i => deviceNames[i]
    ).join(", ");

    $("automationStatus").textContent = setting.enabled
      ? `เปิดระบบอัตโนมัติ · ${setting.target} °C · ${names}`
      : "ปิดระบบอัตโนมัติแล้ว";
  }

  function publishAutomation(setting) {
    if (!client || !client.connected) return;

    client.publish(
      TOPICS.automation,
      JSON.stringify(setting),
      { qos: 1, retain: true },
      error => {
        if (error) {
          console.error(error);
          toast("ส่งค่าระบบอัตโนมัติไม่สำเร็จ");
        }
      }
    );
  }

  $("saveAutomation").addEventListener("click", () => {
    const setting = {
      enabled: $("automationToggle").checked,
      target: Number($("targetTemperature").value),
      fans: autoFanChannels.filter(
        i => $("autoFan" + i).checked
      )
    };

    if (
      !$("targetTemperature").value ||
      !Number.isFinite(setting.target) ||
      setting.target < 10 ||
      setting.target > 50
    ) {
      toast("กรุณากำหนดอุณหภูมิระหว่าง 10–50 °C");
      return;
    }

    if (setting.enabled && !setting.fans.length) {
      toast("กรุณาเลือกพัดลมอย่างน้อย 1 ตัว");
      return;
    }

    localStorage.setItem(
      "lumoraAutomation",
      JSON.stringify(setting)
    );

    showAutomationStatus(setting);
    publishAutomation(setting);

    log(
      "ตั้งค่าระบบอัตโนมัติ",
      setting.enabled
        ? `${setting.target} °C · ${setting.fans.map(i => deviceNames[i]).join(", ")}`
        : "ปิดใช้งาน"
    );

    toast(
      client && client.connected
        ? "บันทึกและส่งค่าระบบอัตโนมัติแล้ว"
        : "บันทึกในอุปกรณ์นี้แล้ว · รอเชื่อมต่อ MQTT"
    );
  });

  const savedAutomation = readAutomation();

  if (savedAutomation) {
    $("automationToggle").checked =
      !!savedAutomation.enabled;

    $("targetTemperature").value =
      savedAutomation.target ?? 30;

    const fans = Array.isArray(savedAutomation.fans)
      ? savedAutomation.fans
      : autoFanChannels;

    autoFanChannels.forEach(i => {
      $("autoFan" + i).checked = fans.includes(i);
    });

    showAutomationStatus({
      ...savedAutomation,
      fans
    });
  }

  // ==============================
  // DAILY SCHEDULE SYSTEM
  // ==============================

  function loadSchedules() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("lumoraSchedules") || "[]"
      );

      schedules = Array.isArray(saved) ? saved : [];

    } catch (_) {
      schedules = [];
    }
  }

  function publishSchedules() {
    if (!client || !client.connected) {
      toast("กรุณาเชื่อมต่อ MQTT ก่อน");
      return;
    }

    const payload = JSON.stringify(schedules);

    console.log(
      "[SCHEDULE] Publishing",
      TOPICS.schedule,
      payload
    );

    client.publish(
      TOPICS.schedule,
      payload,
      { qos: 1, retain: true },
      error => {
        if (error) {
          console.error("[SCHEDULE] Publish failed:", error);
          toast("ส่งตารางเวลาไม่สำเร็จ");
          return;
        }

        console.log(
          "[SCHEDULE] Broker acknowledged",
          payload
        );

        toast("ส่งตารางเวลาไปยัง MQTT แล้ว (รอบอร์ดยืนยัน)");
      }
    );
  }

  function saveSchedules() {
    try {
      localStorage.setItem(
        "lumoraSchedules",
        JSON.stringify(schedules)
      );
    } catch (error) {
      console.error(error);
      toast("บันทึกตารางเวลาไม่สำเร็จ");
      return;
    }

    renderSchedules();
    publishSchedules();
  }

  function renderSchedules() {
    const list = $("scheduleList");

    if (!list) return;

    list.innerHTML = schedules.map((s, i) => `
      <div class="schedule-item">
        <span>
          ${escapeHtml(s.time)} ·
          ${escapeHtml(deviceNames[s.device] || "")} ·
          ${s.action === "true" ? "เปิด" : "ปิด"}
        </span>

        <button type="button" data-remove="${i}">
          ลบ
        </button>
      </div>
    `).join("");
  }

  $("addSchedule").addEventListener("click", () => {
    const time = $("scheduleTime").value;
    const device = Number($("scheduleDevice").value);
    const action = $("scheduleAction").value;

    if (!time) {
      toast("กรุณาเลือกเวลาก่อน");
      return;
    }

    if (!client || !client.connected) {
      toast("กรุณาเชื่อมต่อ MQTT ก่อน");
      return;
    }

    if (schedules.length >= 20) {
      toast("ตั้งเวลาได้สูงสุด 20 รายการ");
      return;
    }

    if (
      !Number.isInteger(device) ||
      device < 0 ||
      device > 6 ||
      !["true", "false"].includes(action)
    ) {
      toast("กรุณาตรวจสอบรายการ");
      return;
    }

    schedules.push({
      time,
      device,
      action
    });

    saveSchedules();

    log(
      "เพิ่มรายการตั้งเวลา",
      `${time} · ${deviceNames[device]} · ${action === "true" ? "เปิด" : "ปิด"}`
    );

    $("scheduleTime").value = "";
  });

  $("scheduleList").addEventListener("click", event => {
    const button = event.target.closest("[data-remove]");

    if (!button) return;

    if (!client || !client.connected) {
      toast("กรุณาเชื่อมต่อ MQTT ก่อน");
      return;
    }

    const index = Number(button.dataset.remove);

    if (!Number.isInteger(index)) return;

    schedules.splice(index, 1);
    saveSchedules();
  });

  loadSchedules();
  renderSchedules();

  // ==============================
  // EXPORT HISTORY CSV
  // ==============================

  $("exportCsv").addEventListener("click", () => {
    if (!history.length) {
      toast("ยังไม่มีประวัติให้ส่งออก");
      return;
    }

    const rows = [
      ["วันและเวลา", "รายการ", "รายละเอียด"],
      ...history.map(x => [
        x.time.toLocaleString("th-TH"),
        x.action,
        x.detail
      ])
    ];

    const csv = "\uFEFF" + rows.map(row =>
      row.map(v =>
        '"' + String(v).replace(/"/g, '""') + '"'
      ).join(",")
    ).join("\r\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "LUMORA-history.csv";
    a.click();

    URL.revokeObjectURL(url);

    toast("ส่งออกประวัติแล้ว");
  });

  // ==============================
  // LUMORA AI
  // ==============================

  let aiBusy = false;
  let aiPending = null;

  function addAiMessage(text, who = "bot") {
    const list = $("aiMessages");

    if (!list) return;

    const row = document.createElement("div");

    row.className = `ai-message ai-message-${who}`;

    if (who === "bot") {
      const avatar = document.createElement("span");

      avatar.className = "ai-avatar";
      avatar.textContent = "✧";

      row.appendChild(avatar);
    }

    const bubble = document.createElement("div");

    bubble.className = "ai-bubble";
    bubble.textContent = text;

    row.appendChild(bubble);
    list.appendChild(row);

    list.scrollTop = list.scrollHeight;
  }

  function aiSetBusy(busy) {
    aiBusy = busy;

    const btn = $("aiSendBtn");
    const input = $("aiInput");

    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? "กำลังคิด..." : "ส่งข้อความ";
    }

    if (input) input.disabled = busy;
  }

  function aiContext() {
    return {
      connected: !!(client && client.connected),

      connectionStatus:
        $("connectionLabel")?.textContent ||
        "ไม่ทราบสถานะ",

      temperature:
        $("temperatureValue")?.textContent ||
        "ยังไม่มีข้อมูล",

      humidity:
        $("humidityValue")?.textContent ||
        "ยังไม่มีข้อมูล",

      devices: deviceNames.map((name, index) => ({
        name,
        state: deviceStates[index] ? "เปิด" : "ปิด"
      })),

      automation: readAutomation()
    };
  }

  function detectAiDeviceCommand(message) {
    const text = String(message || "")
      .toLowerCase()
      .replace(/\s+/g, "");

    const actionMatch = text.match(
      /(เปิดใช้งาน|ปิดใช้งาน|เปิด|ปิด|on|off)/i
    );

    if (!actionMatch) return null;

    const state =
      !/^(ปิด|ปิดใช้งาน|off)$/i.test(actionMatch[0]);

    const allFanWords = [
      "พัดลมทั้งหมด",
      "พัดลมทุกตัว",
      "พัดลมทั้งสาม",
      "พัดลม3ตัว",
      "พัดลมทั้ง3ตัว",
      "พัดลมทุกห้อง"
    ];

    const allLightWords = [
      "ไฟทั้งหมด",
      "ไฟทุกดวง",
      "ไฟทุกห้อง",
      "หลอดไฟทั้งหมด"
    ];

    const allDeviceWords = [
      "อุปกรณ์ทั้งหมด",
      "ทุกอุปกรณ์",
      "ทุกอย่าง",
      "ทั้งบ้าน",
      "อุปกรณ์ทุกตัว"
    ];

    const hasAny = words =>
      words.some(word => text.includes(word));

    if (hasAny(allDeviceWords)) {
      return {
        indices: [0, 1, 2, 3, 4, 5, 6],
        state
      };
    }

    if (hasAny(allFanWords)) {
      return { indices: [4, 5, 6], state };
    }

    if (hasAny(allLightWords)) {
      return { indices: [0, 1, 2, 3], state };
    }

    const aliases = [
      [0, ["ไฟห้องนั่งเล่น", "ไฟห้องรับแขก", "ไฟนั่งเล่น"]],
      [1, ["ไฟห้องนอน"]],
      [2, ["ไฟห้องครัว", "ไฟครัว"]],
      [3, ["ไฟห้องน้ำ"]],
      [4, ["พัดลมห้องนั่งเล่น", "พัดลมห้องรับแขก", "พัดลมนั่งเล่น"]],
      [5, ["พัดลมห้องนอน"]],
      [6, ["พัดลมห้องครัว", "พัดลมครัว"]]
    ];

    for (const [index, words] of aliases) {
      if (words.some(word => text.includes(word))) {
        return { indices: [index], state };
      }
    }

    return null;
  }

  function showAiPending(command) {
    const area = $("aiPendingCommand");

    if (!area) return;

    aiPending = command;
    area.hidden = false;
    area.replaceChildren();

    const names = command.indices.map(
      index => deviceNames[index]
    );

    const label = document.createElement("p");

    label.textContent =
      `ยืนยันคำสั่ง${command.state ? "เปิด" : "ปิด"} ${names.join(", ")}`;

    const confirm = document.createElement("button");

    confirm.type = "button";
    confirm.className = "primary-btn";
    confirm.textContent = "ยืนยันและส่งคำสั่ง";

    const cancel = document.createElement("button");

    cancel.type = "button";
    cancel.className = "secondary-btn";
    cancel.textContent = "ยกเลิก";

    confirm.addEventListener("click", () => {
      if (!aiPending) return;

      const chosen = aiPending;

      if (!client || !client.connected) {
        aiPending = null;
        area.hidden = true;

        addAiMessage(
          "ยังส่งคำสั่งไม่ได้ค่ะ กรุณาเชื่อมต่อ MQTT ก่อนนะคะ"
        );

        return;
      }

      confirm.disabled = true;
      cancel.disabled = true;
      confirm.textContent = "กำลังส่งคำสั่ง...";

      let completed = 0;
      let failed = 0;

      const total = chosen.indices.length;

      chosen.indices.forEach(index => {
        client.publish(
          TOPICS.control,
          JSON.stringify({
            channel: index,
            state: chosen.state
          }),
          { qos: 0 },
          error => {
            completed++;

            if (error) {
              failed++;
            } else {
              deviceStates[index] = chosen.state;

              log(
                "ควบคุมผ่าน AI",
                `${deviceNames[index]}: ${chosen.state ? "เปิด" : "ปิด"}`
              );
            }

            if (completed === total) {
              aiPending = null;
              area.hidden = true;

              renderDevices();
              updateDeviceCount();

              if (failed === 0) {
                addAiMessage(
                  `ส่งคำสั่ง${chosen.state ? "เปิด" : "ปิด"} ${total} รายการไปยัง MQTT แล้วค่ะ`
                );
              } else {
                addAiMessage(
                  `ส่งสำเร็จ ${total - failed} จาก ${total} รายการค่ะ`
                );
              }
            }
          }
        );
      });
    });

    cancel.addEventListener("click", () => {
      aiPending = null;
      area.hidden = true;

      addAiMessage("ยกเลิกคำสั่งแล้วค่ะ");
    });

    area.append(label, confirm, cancel);
  }

  async function sendAiMessage(message) {
    const trimmed = message.trim();

    if (!trimmed || aiBusy) return;

    addAiMessage(trimmed, "user");

    const command = detectAiDeviceCommand(trimmed);

    if (command) {
      if (aiPending) {
        aiPending = null;
        $("aiPendingCommand").hidden = true;
      }

      addAiMessage(
        "ฉันตรวจพบคำสั่งควบคุมอุปกรณ์ กรุณาตรวจสอบและกดยืนยันก่อนส่งคำสั่งนะคะ"
      );

      showAiPending(command);
      return;
    }

    aiSetBusy(true);

    try {
      const response = await fetch(AI_WORKER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: trimmed,
          context: aiContext()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || `เชื่อมต่อ AI ไม่สำเร็จ (${response.status})`
        );
      }

      const answer =
        data.answer ||
        data.reply ||
        data.text ||
        data.response;

      if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("AI ไม่ได้ส่งข้อความตอบกลับมา");
      }

      addAiMessage(answer.trim());

    } catch (error) {
      console.error("LUMORA AI:", error);

      addAiMessage(
        `ขออภัยค่ะ ตอนนี้เชื่อมต่อ AI ไม่สำเร็จ: ${error.message}`
      );

    } finally {
      aiSetBusy(false);
      $("aiInput")?.focus();
    }
  }

  $("aiChatForm")?.addEventListener("submit", event => {
    event.preventDefault();

    const input = $("aiInput");

    if (!input) return;

    const message = input.value;

    input.value = "";
    sendAiMessage(message);
  });

  // ==============================
  // INITIALIZE LUMORA
  // ==============================

  loadSettings();
  renderDevices();
  updateDeviceCount();
  renderHistory();

})();