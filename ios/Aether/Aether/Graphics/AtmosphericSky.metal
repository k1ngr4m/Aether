#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

// Fast lightweight 2D hash & 3-octave FBM tuned for 120Hz ProMotion iPhones
static inline float hash21(float2 p) {
    p = fract(p * float2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

static inline float noise2D(float2 p) {
    float2 i = floor(p);
    float2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + float2(1.0, 0.0));
    float c = hash21(i + float2(0.0, 1.0));
    float d = hash21(i + float2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

static inline float fbm3(float2 p) {
    float v = 0.0;
    float amp = 0.54;
    for (int i = 0; i < 3; i++) {
        v += amp * noise2D(p);
        p = p * 2.05 + float2(13.7, 27.3);
        amp *= 0.48;
    }
    return v;
}

/// Real-time atmospheric sky shader (rendered at 0.35x resolution & smoothly upscaled by GPU)
/// Scenes: 0 clear-day, 1 golden-hour, 2 cloudy, 3 rain, 4 thunderstorm, 5 snow, 6 fog, 7 clear-night
[[ stitchable ]] half4 atmosphericSky(
    float2 position,
    half4 currentColor,
    float2 size,
    float time,
    float sceneIndex,
    float cloudCover,
    float windSpeed
) {
    float2 uv = position / max(size, float2(1.0));
    float aspect = size.x / max(size.y, 1.0);
    float elev = clamp(1.0 - uv.y, 0.0, 1.0);

    int sc = int(round(sceneIndex));

    float3 zenith = float3(0.016, 0.082, 0.188);
    float3 mid    = float3(0.047, 0.220, 0.431);
    float3 horiz  = float3(0.157, 0.447, 0.659);
    float3 sunCol = float3(1.000, 0.945, 0.788);
    float2 sunUV  = float2(0.76, 0.18);
    float sunPow  = 0.95;
    float3 cloudTint = float3(0.86, 0.92, 1.0);
    float cloudBaseAlpha = 0.24;
    float fogFactor = 0.0;

    if (sc == 1) { // golden-hour
        zenith = float3(0.047, 0.078, 0.200);
        mid    = float3(0.231, 0.173, 0.329);
        horiz  = float3(0.851, 0.447, 0.212);
        sunCol = float3(1.000, 0.745, 0.420);
        sunUV  = float2(0.72, 0.34);
        sunPow = 1.22;
        cloudTint = float3(0.996, 0.843, 0.667);
        cloudBaseAlpha = 0.36;
    } else if (sc == 2) { // cloudy
        zenith = float3(0.039, 0.067, 0.122);
        mid    = float3(0.102, 0.157, 0.251);
        horiz  = float3(0.224, 0.298, 0.400);
        sunCol = float3(0.796, 0.835, 0.882);
        sunUV  = float2(0.70, 0.22);
        sunPow = 0.30;
        cloudTint = float3(0.580, 0.639, 0.722);
        cloudBaseAlpha = 0.56;
    } else if (sc == 3) { // rain
        zenith = float3(0.020, 0.043, 0.086);
        mid    = float3(0.055, 0.118, 0.212);
        horiz  = float3(0.122, 0.216, 0.329);
        sunCol = float3(0.490, 0.827, 0.988);
        sunUV  = float2(0.65, 0.20);
        sunPow = 0.15;
        cloudTint = float3(0.392, 0.455, 0.545);
        cloudBaseAlpha = 0.64;
    } else if (sc == 4) { // thunderstorm
        zenith = float3(0.012, 0.024, 0.059);
        mid    = float3(0.051, 0.086, 0.161);
        horiz  = float3(0.110, 0.165, 0.259);
        sunCol = float3(0.576, 0.773, 0.992);
        sunUV  = float2(0.50, 0.18);
        sunPow = 0.12;
        cloudTint = float3(0.278, 0.333, 0.412);
        cloudBaseAlpha = 0.74;
    } else if (sc == 5) { // snow
        zenith = float3(0.043, 0.086, 0.157);
        mid    = float3(0.118, 0.200, 0.310);
        horiz  = float3(0.353, 0.478, 0.600);
        sunCol = float3(0.878, 0.949, 0.996);
        sunUV  = float2(0.70, 0.22);
        sunPow = 0.35;
        cloudTint = float3(0.796, 0.835, 0.882);
        cloudBaseAlpha = 0.50;
    } else if (sc == 6) { // fog
        zenith = float3(0.051, 0.082, 0.133);
        mid    = float3(0.145, 0.200, 0.271);
        horiz  = float3(0.392, 0.455, 0.545);
        sunCol = float3(0.886, 0.910, 0.941);
        sunUV  = float2(0.60, 0.25);
        sunPow = 0.22;
        cloudTint = float3(0.796, 0.835, 0.882);
        cloudBaseAlpha = 0.68;
        fogFactor = 0.32;
    } else if (sc == 7) { // clear-night
        zenith = float3(0.012, 0.020, 0.055);
        mid    = float3(0.028, 0.055, 0.125);
        horiz  = float3(0.065, 0.135, 0.245);
        sunCol = float3(0.720, 0.860, 1.000);
        sunUV  = float2(0.78, 0.16);
        sunPow = 0.38;
        cloudTint = float3(0.28, 0.38, 0.54);
        cloudBaseAlpha = 0.18;
    }

    // 3-stop Rayleigh vertical atmospheric gradient
    float3 col = mix(horiz, mid, smoothstep(0.0, 0.52, elev));
    col = mix(col, zenith, smoothstep(0.45, 1.0, elev));

    // Mie solar/lunar scattering halo
    float2 dSun = (uv - sunUV) * float2(aspect, 1.0);
    float distSun = length(dSun);
    float mieGlow = exp(-distSun * 4.5) * 0.42 * sunPow;
    float sunCore = exp(-distSun * 20.0) * 0.60 * sunPow;
    col += sunCol * (mieGlow + sunCore);

    // Single lightweight 3-octave FBM volumetric cloud layer driven by cloudCover & windSpeed
    float speed = 0.012 + clamp(windSpeed, 0.0, 90.0) * 0.0007;
    float2 cloudUV = float2(uv.x * 2.4 * aspect + time * speed, uv.y * 2.8);
    float n1 = fbm3(cloudUV);
    float cloudDensity = smoothstep(0.38, 0.82, n1);
    float coverBoost = mix(0.45, 1.25, clamp(cloudCover / 100.0, 0.0, 1.0));
    float cloudMask = cloudDensity * clamp(cloudBaseAlpha * coverBoost, 0.0, 0.82) * smoothstep(0.08, 0.65, elev);
    float3 litCloud = mix(cloudTint * 0.70, cloudTint + sunCol * 0.16, smoothstep(0.42, 0.84, n1));
    col = mix(col, litCloud, cloudMask);

    // Thunderstorm internal cloud lightning pulses
    if (sc == 4) {
        float flashWave = pow(max(0.0, sin(time * 0.85) * sin(time * 3.7 + 1.1)), 18.0);
        float2 boltPos = float2(0.35 + 0.3 * sin(floor(time * 0.5)), 0.22);
        float boltGlow = exp(-length((uv - boltPos) * float2(aspect, 1.0)) * 3.2);
        col += float3(0.68, 0.84, 1.0) * flashWave * boltGlow * 1.4;
    }

    // Fog atmospheric haze
    if (fogFactor > 0.0) {
        col = mix(col, horiz * 1.08, fogFactor * (0.55 + 0.45 * n1));
    }

    return half4(half3(clamp(col, 0.0, 1.0)), 1.0h);
}
