---
name: "Rumo Júnior"
description: "Editorial directory design system in crisp white, elegant burnt orange, and deep bordeaux for connecting junior psychologists with OPP supervisors in Portugal."
---

> **Paleta atual do site (dez 2026):** laranja queimado (`#C2410C`) para ações, azul-marinho (`#1E2A52`) para estrutura e roxo (`#5B3FA0`) só no plano Plus, sobre fundo branco e cinzento-azulado. Substitui o bordô e os tons rosados deste guia. As fontes e as formas mantêm-se.

## Overview

**Rumo Júnior** is a Portuguese directory connecting junior psychologists (*psicólogos júniores*) with certified supervisors (*orientadores*) who have open placements for the *Ano Profissional Júnior* (OPP). The visual direction pairs a crisp **White, Elegant Orange & Bordeaux** palette with **Pill-Accented Directory** geometry and **Fraunces + Proza Libre** editorial typography.

The interface feels calm, trustworthy, and unmistakably human—like a well-edited Portuguese professional journal rather than a generic tech platform.

### Do's and Don'ts
- **Do** use generous breathing room, crisp `1px` hairline borders, and clean white/light-neutral tonal layering (`surface` → `surface-container-low` → `surface-container-lowest`).
- **Do** keep copy direct, clear, and written in natural European Portuguese (PT-PT).
- **Don't** use purple, violet, or indigo gradients anywhere in the interface.
- **Don't** use emojis as icons, badges, or decorative flourishes; use Material Symbols Outlined with uniform weight.
- **Don't** use generic AI buzzwords, neon glows, or stacked 3-column icon-title-description cliché grids.

## Colors

The palette pairs **Crisp White** (`#FFFFFF` / `#F9F9F9`) for open reading surfaces with **Elegant Burnt Orange** (`#97330D` / `#B84A24`) for primary actions and **Deep Bordeaux** (`#6B1D2F` / `#5E1326`) for rich structural accents and highlights.

- **Primary:** Elegant burnt orange used for primary calls to action, active states, and key interactive controls.
- **Secondary:** Soft warm terracotta-blush tints used for filter chips, compatibility badges, and supporting metadata.
- **Tertiary:** Deep bordeaux accents used for featured supervisor badges, final callout sections, and editorial contrast.

```yaml
colors:
  elegant-orange: "#B84A24"
  bordeaux: "#6B1D2F"
  light:
    primary: "#97330D"
    on-primary: "#FFFFFF"
    primary-container: "#6B1D2F"
    on-primary-container: "#FFECED"
    secondary: "#88503D"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFEDE8"
    on-secondary-container: "#5D1800"
    tertiary: "#6B1D2F"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFECED"
    on-tertiary-container: "#5E1326"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FFFFFF"
    on-background: "#1A1C1C"
    surface: "#FFFFFF"
    surface-dim: "#DADADA"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F8F7F6"
    surface-container: "#F2F0EE"
    surface-container-high: "#EAE7E4"
    surface-container-highest: "#E2DFDC"
    on-surface: "#1A1C1C"
    surface-variant: "#F5ECE9"
    on-surface-variant: "#57423B"
    outline: "#715952"
    outline-variant: "#DEC0B7"
    inverse-surface: "#2F3131"
    inverse-on-surface: "#F0F1F1"
    inverse-primary: "#FFB59E"
  dark:
    primary: "#FFB59E"
    on-primary: "#5D1800"
    primary-container: "#6B1D2F"
    on-primary-container: "#FFECED"
    secondary: "#FFB59E"
    on-secondary: "#512314"
    secondary-container: "#6F3B2A"
    on-secondary-container: "#FFEDE8"
    tertiary: "#FFB2BC"
    on-tertiary: "#5E1326"
    tertiary-container: "#6B1D2F"
    on-tertiary-container: "#FFECED"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121414"
    on-background: "#E2E2E2"
    surface: "#121414"
    surface-dim: "#121414"
    surface-bright: "#37393A"
    surface-container-lowest: "#0C0F0F"
    surface-container-low: "#1A1C1C"
    surface-container: "#1E2020"
    surface-container-high: "#282A2B"
    surface-container-highest: "#333535"
    on-surface: "#E2E2E2"
    surface-variant: "#57423B"
    on-surface-variant: "#DEC0B7"
    outline: "#A68B83"
    outline-variant: "#57423B"
    inverse-surface: "#E2E2E2"
    inverse-on-surface: "#2F3131"
    inverse-primary: "#A53C17"
```

## Typography

**Fraunces** brings editorial warmth and authority to display and section headlines. **Proza Libre** handles all UI copy, filter labels, and card metadata with open counters and crisp Portuguese diacritics. **Source Code Pro** is reserved for tabular numbers, prices, and compatibility scores.

```yaml
typography:
  display-lg:
    fontFamily: "Fraunces"
    fontSize: 48px
    fontWeight: 600
    lineHeight: 54px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Fraunces"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.15px
  headline-md:
    fontFamily: "Fraunces"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Proza Libre"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Proza Libre"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Proza Libre"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Proza Libre"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Proza Libre"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Proza Libre"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop layouts use a **Fixed-Max-Width 12-Column Grid** (`max-w-6xl`, 1152px–1200px) with generous side margins and a compact, direct vertical rhythm (`48px`–`64px` between sections). Multi-column splits collapse cleanly to single columns on smaller viewports.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 56px
  page-margin: 32px
```

## Elevation & Depth

Hierarchy relies on **Tonal Layers** and **Low-Contrast Outlines** (`1px` `outline-variant` borders) rather than heavy drop shadows. Primary cards sit on `surface-container-lowest` (`#FFFFFF`) over `surface` (`#F9FAF5`), with subtle ambient shadows reserved only for interactive preview cards and floating states.

## Shapes

A **Pill-Accented Directory** language: cards and interactive panels use `16px` (`rounded-lg`) corners, nested inner tags use `8px` (`rounded-DEFAULT`), and all primary buttons, filter chips, and status pills use `9999px` (`rounded-full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is understated and tactile. Hover and active transitions on pill buttons and filter chips complete within `120ms`, while tab switches and feature spotlight previews ease smoothly over `220ms`. Respect `prefers-reduced-motion` and animate only `transform`, `opacity`, and color properties.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Simples, próximo e humano. Direto ao assunto, sem jargão corporativo nem promessas vazias de tecnologia. Exemplo: *"Encontre orientadores com vaga aberta na sua área e distrito"* em vez de *"Revolucione a sua jornada profissional com inteligência"*.
- **Capitalisation:** Sentence case em títulos, botões, separadores e etiquetas (*"Ver orientadores com vaga"*, *"Como funciona"*).
- **Terminology:** Usar sempre *psicólogo júnior* (ou *júnior*), *orientador*, *Ano Profissional Júnior (APJ)*, *vaga*, e *encaminhamento* / *candidatura*.
- **Button and action labels:** Verbos claros e concretos (*"Ver orientadores com vaga"*, *"Criar perfil grátis"*, *"Comparar planos"*).
- **Numbers, dates, and units:** Preços em português de Portugal com espaço antes do símbolo de euro (`0 €`, `5 €`, `12 €`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
