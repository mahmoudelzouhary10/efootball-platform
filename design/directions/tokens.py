"""Design tokens per direction, used by the component sheets."""
TOKENS = {
    "a": dict(bg="#f4f5f1", s="#ffffff", s2="#eef1ec", ink="#14201a", muted="#55635b", line="#d5dbd3", pri="#0c5a3c", pri_ink="#ffffff",
              live="#c8102e", live_ink="#ffffff", ok="#0c7a4a", warn="#a85d00", bad="#c8102e", gold="#9a7212",
              d="'Big Shoulders Display',sans-serif", t="'Public Sans',sans-serif", shape="border-radius:4px;border:1px solid #d5dbd3;",
              btn_shape="border-radius:6px;", chip_shape="border-radius:999px;",
              swatches=[("Paper", "#f4f5f1", "#14201a"), ("Pitch", "#0c5a3c", "#fff"), ("Card red", "#c8102e", "#fff"), ("Official gold", "#9a7212", "#fff"), ("Ink", "#14201a", "#fff")]),
    "b": dict(bg="#0d1428", s="#141d38", s2="#1c2748", ink="#eef2fb", muted="#9aa8c9", line="#2c3a66", pri="#4f8cff", pri_ink="#06142e",
              live="#ffb31a", live_ink="#1d1300", ok="#3ccf8e", warn="#ffb31a", bad="#ff5d6c", gold="#e8c46a",
              d="'Saira Condensed',sans-serif", t="'IBM Plex Sans',sans-serif",
              shape="clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px));",
              btn_shape="clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px));", chip_shape="",
              swatches=[("Studio", "#0d1428", "#eef2fb"), ("Panel", "#1c2748", "#eef2fb"), ("Your turn", "#4f8cff", "#06142e"), ("Live", "#ffb31a", "#1d1300"), ("Official", "#e8c46a", "#1d1300")]),
    "c": dict(bg="#eceff3", s="#ffffff", s2="#f5f7f9", ink="#141821", muted="#5a6372", line="#dde2e8", pri="#0d6e6e", pri_ink="#ffffff",
              live="#e0560c", live_ink="#ffffff", ok="#1d8a4f", warn="#a85d00", bad="#c0392b", gold="#8a6a10",
              d="'Archivo Variable',sans-serif", t="'Archivo Variable',sans-serif", shape="border-radius:18px;", btn_shape="border-radius:14px;",
              chip_shape="border-radius:999px;", extra="h1,h2,.bug,.mc b{font-stretch:125%}",
              swatches=[("Cool grey", "#eceff3", "#141821"), ("Clan teal", "#0d6e6e", "#fff"), ("Your move", "#ff6a1a", "#3a1500"), ("Night", "#141821", "#fff"), ("Official", "#f7eccb", "#8a6a10")]),
}
