# Screenpipe Configuration Options & Tracking

**Purpose**: Document different Screenpipe configurations to improve OCR quality for Agen-Teach project.

**Current Issue**: OCR output is extremely noisy - capturing full screen with all UI elements, overlapping windows, and partial text.

---

## Current Setup

**Running Command**:
```bash
~/bin/screenpipe --audio-transcription-engine whisper-large-v3-turbo --fps 1.0 --port 3030
```

**Current Settings**:
- OCR Engine: AppleNative (default)
- Capture: Full screen, all windows
- FPS: 1.0
- Audio: Whisper Large V3 Turbo (local)

**Quality**: ⭐️☆☆☆☆ (Very noisy, barely usable)

---

## OCR Engine Options

### 1. AppleNative (Current)
**Description**: macOS Vision framework OCR

**Pros**:
- Fast
- Local (no API costs)
- No setup required

**Cons**:
- Lower accuracy
- Struggles with complex layouts
- Noisy on full screen capture

**Setup**:
```bash
# Already default, no flags needed
~/bin/screenpipe --ocr-engine apple-native
```

**Quality**: ⭐️☆☆☆☆

---

### 2. Tesseract
**Description**: Open source OCR engine

**Pros**:
- Free and local
- Configurable (DPI, PSM, OEM settings)
- Often better than Apple Vision
- Cross-platform

**Cons**:
- Slower than AppleNative
- Requires tesseract installation
- May need tuning

**Setup**:
```bash
# Install tesseract if not present
brew install tesseract

# Run with tesseract
~/bin/screenpipe --ocr-engine tesseract --fps 0.5
```

**Quality**: ⭐️⭐️☆☆☆ (Estimated, needs testing)

**Status**: ❓ Not tested yet

---

### 3. Unstructured (Cloud Service)
**Description**: Third-party cloud OCR service (unstructured.io)

**Pros**:
- Higher accuracy than local options
- Handles complex layouts
- Structured output with coordinates

**Cons**:
- Requires paid API subscription
- Not local (privacy concern)
- Adds latency
- Requires API key

**Setup**:
```bash
# 1. Sign up at https://unstructured.io
# 2. Get API key from dashboard
# 3. Export key
export UNSTRUCTURED_API_KEY='your-key-here'

# 4. Run with unstructured
~/bin/screenpipe --ocr-engine unstructured --fps 0.5
```

**Cost**: See unstructured.io pricing
**Quality**: ⭐️⭐️⭐️☆☆ (Estimated)
**Status**: ❓ Not tested yet (requires subscription)

---

### 4. Custom OCR (GPT-4 Vision / Claude)
**Description**: Use your own HTTP endpoint with AI vision models

**Pros**:
- Highest quality possible
- Can use GPT-4V or Claude
- Full control over processing
- Can add custom logic/filtering

**Cons**:
- Requires implementation
- API costs per frame
- Higher latency
- Need to maintain custom service

**Setup**:
```bash
# 1. Create HTTP endpoint that:
#    - Accepts POST with base64 JPEG image
#    - Calls GPT-4V or Claude API
#    - Returns JSON: { "text": "...", "structured_data": {...}, "confidence": 0.95 }

# 2. Configure Screenpipe
~/bin/screenpipe \
  --ocr-engine custom \
  --custom-ocr-api-url "http://localhost:8080/ocr" \
  --custom-ocr-api-key "your-key"
```

**Implementation**: See `src/screenpipe/screenpipe-vision/src/custom_ocr.rs` for format requirements

**Quality**: ⭐️⭐️⭐️⭐️⭐️ (Estimated)
**Status**: ❓ Not implemented yet

---

## Screen Capture Configuration Options

### Option A: Capture Only Focused Window
**Description**: Only capture the currently active/focused window (DEFAULT behavior)

**Command**:
```bash
~/bin/screenpipe --fps 0.5

# By default, --capture-unfocused-windows is false (omit the flag)
# To capture ALL windows, add: --capture-unfocused-windows
```

**Impact**:
- ✅ Dramatically reduces noise
- ✅ Only processes relevant content
- ✅ Lower CPU/memory usage
- ❌ Misses context from other windows

**Recommended**: ✅ YES - Start here

---

### Option B: Filter Specific Windows
**Description**: Only capture specific applications

**Command**:
```bash
~/bin/screenpipe \
  --included-windows "Code,Terminal,Warp,Chrome" \
  --fps 0.5
```

**Impact**:
- ✅ Reduces noise from system UI
- ✅ Focus on relevant apps
- ✅ More context than focus-only
- ❌ Need to know app names in advance

**Recommended**: ✅ YES - For known workflows

---

### Option C: Exclude Specific Windows
**Description**: Capture everything except certain apps

**Command**:
```bash
~/bin/screenpipe \
  --ignored-windows "Dock,Finder,System Settings" \
  --fps 0.5
```

**Impact**:
- ✅ Removes system noise
- ❌ Still captures multiple apps
- ❌ May still be noisy

**Recommended**: ⚠️ MAYBE - Less effective than include list

---

### Option D: Lower Frame Rate
**Description**: Reduce capture frequency to reduce noise and overhead

**Command**:
```bash
~/bin/screenpipe --fps 0.5  # One frame every 2 seconds
```

**Impact**:
- ✅ Less duplicate/noisy data
- ✅ Lower CPU usage
- ✅ Faster OCR processing
- ❌ May miss rapid changes

**Recommended**: ✅ YES - Start with 0.5 FPS

---

## UI Monitoring (Alternative to OCR)

### What is UI Monitoring?
Instead of taking screenshots and OCR'ing them, UI monitoring uses **macOS Accessibility APIs** to get structured data directly from applications.

**What You Get**:
- Element types: Button, TextField, StaticText, Menu, etc.
- Element values: Actual text content
- Element positions: Screen coordinates
- Element hierarchy: Parent/child relationships
- Actions: What can be done with each element

**vs OCR**:
- ✅ Much cleaner, structured data
- ✅ No visual noise or OCR errors
- ✅ Semantic information (this IS a button, not just text that looks like one)
- ✅ Better for understanding user interactions
- ❌ May miss visual-only content (images, charts)
- ❌ Experimental feature

### Enable UI Monitoring
```bash
~/bin/screenpipe --enable-ui-monitoring
```

**Can combine with OCR** for best of both worlds:
```bash
~/bin/screenpipe \
  --enable-ui-monitoring \
  --fps 0.5
```

This gives you:
- Structured UI element data (from accessibility APIs)
- Text content via OCR (for visual elements)
- Both streams available via the API

---

## Recommended Configurations to Try

### ⭐️ Configuration 0: UI Monitoring + Focused Window (RECOMMENDED FOR L1-TEACH)
```bash
pkill screenpipe

~/bin/screenpipe \
  --audio-transcription-engine whisper-large-v3-turbo \
  --enable-ui-monitoring \
  --fps 0.5 \
  --port 3030

# Note: --capture-unfocused-windows is NOT included (defaults to false = focused window only)
```

**Why**:
- Structured UI data (clean, semantic)
- Still gets OCR from focused window (visual content)
- Perfect for teaching workflows (you see what user clicks/types)
- Lower noise than OCR-only

**Best for**: Agen-Teach Phase 1 Event Normalizer - gives you both UI structure AND screen content

---

### Configuration 1: Focus-Only + Tesseract
```bash
pkill screenpipe

~/bin/screenpipe \
  --audio-transcription-engine whisper-large-v3-turbo \
  --ocr-engine tesseract \
  --fps 0.5 \
  --port 3030
```

**Why**: Better OCR quality, local and free

---

### Configuration 2: Focus-Only + AppleNative + Low FPS
```bash
pkill screenpipe

~/bin/screenpipe \
  --audio-transcription-engine whisper-large-v3-turbo \
  --fps 0.5 \
  --port 3030
```

**Why**: Minimal change from current, isolates the problem

---

### Configuration 3: Window Filter + Tesseract
```bash
pkill screenpipe

~/bin/screenpipe \
  --audio-transcription-engine whisper-large-v3-turbo \
  --ocr-engine tesseract \
  --included-windows "Code,Warp,Terminal" \
  --fps 0.5 \
  --port 3030
```

**Why**: Good balance between context and noise reduction

---

## Testing Log

| Date | Configuration | OCR Quality | Notes |
|------|--------------|-------------|-------|
| 2025-10-24 | Default (full screen, AppleNative, 1.0 FPS) | ⭐️☆☆☆☆ | Extremely noisy, barely usable. Captures all UI elements, overlapping windows. |
| | | | |
| | | | |

---

## How to Check UI Monitoring Data

Once you enable UI monitoring with `--enable-ui-monitoring`, you can query the data:

```bash
# Check UI events via API
curl "http://localhost:3030/search?content_type=ui&limit=5" | jq

# Or in the visualizer
# Open: file:///Users/nateplax/l1/agen-teach/screenpipe-visualizer.html
# Look for events with type "ui" instead of "ocr"
```

**UI Event Structure** (from accessibility APIs):
```json
{
  "type": "UI",
  "content": {
    "element_type": "Button",
    "element_value": "Submit",
    "position": {"x": 150, "y": 200},
    "app_name": "Safari",
    "window_name": "Login Page",
    "action": "click",
    "timestamp": "2025-10-24T..."
  }
}
```

**vs OCR Event**:
```json
{
  "type": "OCR",
  "content": {
    "text": "Submit\nUsername\n...",  // Noisy, unstructured
    "app_name": "Safari",
    "timestamp": "2025-10-24T..."
  }
}
```

---

## Additional Screenpipe Flags

### Audio Options
```bash
# Use Deepgram for transcription (100ms vs 500ms latency)
--audio-transcription-engine deepgram
export DEEPGRAM_API_KEY='your-key'

# Enable real-time audio transcription
--enable-realtime-audio-transcription
```

---

### Monitor Selection
```bash
# List available monitors
~/bin/screenpipe --list-monitors

# Capture specific monitor
~/bin/screenpipe --monitor-id 0
```

---

## For Agen-Teach Integration

### What We Need:
1. **Clean text extraction** from active application
2. **Audio transcription** of voice narration
3. **Minimal noise** from UI chrome and system elements
4. **Context preservation** when switching between apps

### Recommendation:
Start with **Configuration 1** (Focus-Only + Tesseract):
- Provides cleanest text
- Captures only relevant window
- Still free and local
- Good balance for teaching workflows

### Future Considerations:
- Custom OCR with GPT-4V for highest quality (once POC is validated)
- UI Monitoring for structured data (may be better for action tracking)
- Window filtering for specific teaching scenarios

---

## Resources

- **Screenpipe Docs**: https://docs.screenpi.pe
- **CLI Reference**: `~/bin/screenpipe --help`
- **Custom OCR Format**: `src/screenpipe/screenpipe-vision/src/custom_ocr.rs`
- **Visualizer**: `file:///Users/nateplax/l1/agen-teach/screenpipe-visualizer.html`

---

## Next Steps

**Priority 1**: Try UI Monitoring
- [ ] Test Configuration 0 (UI Monitoring + Focused Window) ⭐️ RECOMMENDED
- [ ] Check UI event data: `curl "http://localhost:3030/search?content_type=ui&limit=5" | jq`
- [ ] Verify in visualizer (should see both "UI" and "OCR" events)
- [ ] Document quality difference in Testing Log

**Priority 2**: Compare OCR Engines
- [ ] Test Configuration 1 (Focus + Tesseract)
- [ ] Test Configuration 2 (Focus + AppleNative)
- [ ] Compare quality in visualizer
- [ ] Document results in Testing Log

**Priority 3**: Make Decision
- [ ] Choose best configuration for Agen-Teach Phase 1
- [ ] Update Agen-Teach Event Normalizer to handle UI events
- [ ] Consider custom OCR implementation for production (if needed)

---

**Last Updated**: 2025-10-24
**Status**: Experimentation phase