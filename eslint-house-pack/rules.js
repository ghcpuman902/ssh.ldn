// House lint pack: Mangle's written UI rules, enforced by ESLint.
// Source of truth: manglekuo/packages/eslint-config/house/.
// ssh.ldn keeps a verbatim copy in eslint-house-pack/. Edit here, then copy.
// Every message says what is wrong and how to fix it, in plain words.

/** @typedef {import("eslint").Rule.RuleModule} Rule */

const CLASS_FUNCTIONS = new Set(["cn", "clsx", "cx", "classNames", "twMerge"])

/** Strip Tailwind variants (`md:`, `[&:hover]:`) and the important marker. */
function baseToken(token) {
  let depth = 0
  let cut = -1
  for (let i = 0; i < token.length; i++) {
    const c = token[i]
    if (c === "[" || c === "(") depth++
    else if (c === "]" || c === ")") depth--
    else if (c === ":" && depth === 0) cut = i
  }
  return token.slice(cut + 1).replace(/^!/, "").replace(/!$/, "")
}

function tokensOf(text) {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map(baseToken)
}

function templateText(node) {
  return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join(" ")
}

/** Every static string inside an expression such as cn("a", cond && "b"). */
function collectStrings(node, out = []) {
  if (!node) return out
  switch (node.type) {
    case "Literal":
      if (typeof node.value === "string") out.push(node.value)
      break
    case "TemplateLiteral":
      out.push(templateText(node))
      break
    case "JSXExpressionContainer":
      collectStrings(node.expression, out)
      break
    case "CallExpression":
      node.arguments.forEach((a) => collectStrings(a, out))
      break
    case "ConditionalExpression":
      collectStrings(node.consequent, out)
      collectStrings(node.alternate, out)
      break
    case "LogicalExpression":
    case "BinaryExpression":
      collectStrings(node.left, out)
      collectStrings(node.right, out)
      break
    case "ArrayExpression":
      node.elements.forEach((e) => collectStrings(e, out))
      break
    case "ObjectExpression":
      node.properties.forEach((p) => {
        if (p.type === "Property" && p.key.type === "Literal") {
          collectStrings(p.key, out)
        }
      })
      break
    default:
  }
  return out
}

function calleeName(node) {
  return node.callee.type === "Identifier" ? node.callee.name : null
}

/**
 * Build a rule that looks at the class tokens of each static string, and of
 * all the static strings inside one cn()/clsx() call taken together.
 * `check(tokens)` returns a list of `{ messageId, data }` problems.
 */
function classTokenRule({ description, messages, check }) {
  return {
    meta: { type: "problem", docs: { description }, schema: [], messages },
    create(context) {
      const report = (node, tokens) => {
        const problems = check(new Set(tokens), tokens)
        for (const { messageId, data } of problems) {
          context.report({ node, messageId, data })
          return true
        }
        return false
      }
      return {
        Literal(node) {
          if (typeof node.value === "string") report(node, tokensOf(node.value))
        },
        TemplateLiteral(node) {
          report(node, tokensOf(templateText(node)))
        },
        CallExpression(node) {
          const name = calleeName(node)
          if (!name || !CLASS_FUNCTIONS.has(name)) return
          const strings = node.arguments.flatMap((a) => collectStrings(a))
          if (strings.length < 2) return
          const alone = strings.some((s) => check(new Set(tokensOf(s))).length > 0)
          if (alone) return
          report(node, strings.flatMap(tokensOf))
        },
      }
    },
  }
}

/* ------------------------------------------------------------------ */
/* 1. No uppercase eyebrow with wide tracking                          */
/* ------------------------------------------------------------------ */

function isWideTrackingToken(token) {
  if (/^tracking-(wide|wider|widest)$/.test(token)) return true
  const m = /^tracking-\[(-?)([0-9]*\.?[0-9]+)/.exec(token)
  return Boolean(m && !m[1] && Number(m[2]) > 0)
}

const EYEBROW_MESSAGE =
  "Uppercase text with wide letter spacing (an eyebrow or caption) is banned. " +
  "Fix: remove `uppercase` and the wide `tracking-*` class, and write the label in sentence case with normal spacing, " +
  "for example `text-sm font-medium text-muted-foreground`. Plain `uppercase` on its own, such as for a real acronym, is fine."

const noEyebrowBase = classTokenRule({
  description: "Ban uppercase combined with wide tracking in Tailwind classes",
  messages: { eyebrow: EYEBROW_MESSAGE },
  check: (set, tokens = [...set]) =>
    set.has("uppercase") && tokens.some(isWideTrackingToken)
      ? [{ messageId: "eyebrow", data: {} }]
      : [],
})

/** @type {Rule} */
export const noEyebrowCaps = {
  ...noEyebrowBase,
  create(context) {
    const visitors = noEyebrowBase.create(context)
    const keyName = (p) =>
      p.type === "Property" && !p.computed
        ? p.key.type === "Identifier"
          ? p.key.name
          : String(p.key.value)
        : null
    return {
      ...visitors,
      ObjectExpression(node) {
        const upper = node.properties.some(
          (p) =>
            keyName(p) === "textTransform" &&
            p.value.type === "Literal" &&
            p.value.value === "uppercase"
        )
        const spaced = node.properties.some((p) => {
          if (keyName(p) !== "letterSpacing" || p.value.type !== "Literal") return false
          const n = parseFloat(String(p.value.value))
          return Number.isFinite(n) && n > 0
        })
        if (upper && spaced) {
          context.report({ node, messageId: "eyebrow" })
        }
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 2. Inputs are 17px or larger                                        */
/* ------------------------------------------------------------------ */

const INPUT_ELEMENTS = new Set([
  "input",
  "textarea",
  "select",
  "Input",
  "Textarea",
  "NativeSelect",
  "SelectTrigger",
])
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "range",
  "file",
  "hidden",
  "submit",
  "button",
  "reset",
  "color",
  "image",
])
const MIN_FONT_PX = 17

function smallFontToken(token) {
  if (/^text-(xs|sm|base)(\/.+)?$/.test(token)) return true
  const m = /^text-\[(\d*\.?\d+)(px|rem|em)\](\/.+)?$/.exec(token)
  if (!m) return false
  const px = Number(m[1]) * (m[2] === "px" ? 1 : 16)
  return px < MIN_FONT_PX
}

/** @type {Rule} */
export const minInputFontSize = {
  meta: {
    type: "problem",
    docs: { description: "Text inputs must be at least 17px on every breakpoint" },
    schema: [],
    messages: {
      small:
        "This input text is smaller than 17px (`{{token}}`). Inputs must be 17px or larger on every screen size, " +
        "because smaller text makes iOS zoom the page. Fix: use `text-[17px]` (or `text-lg`) and remove the smaller " +
        "`text-xs`, `text-sm` or `text-base` class, including breakpoint versions like `md:text-sm`.",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier" || !INPUT_ELEMENTS.has(node.name.name)) return
        const attrs = node.attributes.filter((a) => a.type === "JSXAttribute")
        const type = attrs.find((a) => a.name.name === "type")
        const typeValue = type && type.value && type.value.type === "Literal" ? type.value.value : null
        if (typeof typeValue === "string" && NON_TEXT_INPUT_TYPES.has(typeValue)) return
        const className = attrs.find((a) => a.name.name === "className")
        if (className && className.value) {
          const tokens = collectStrings(className.value).flatMap(tokensOf)
          const bad = tokens.find(smallFontToken)
          if (bad) {
            context.report({ node: className, messageId: "small", data: { token: bad } })
            return
          }
        }
        const style = attrs.find((a) => a.name.name === "style")
        const obj = style && style.value && style.value.expression
        if (obj && obj.type === "ObjectExpression") {
          for (const p of obj.properties) {
            if (p.type !== "Property" || p.key.type !== "Identifier" || p.key.name !== "fontSize") continue
            if (p.value.type !== "Literal") continue
            const px = parseFloat(String(p.value.value))
            const small = Number.isFinite(px) && px < MIN_FONT_PX && !String(p.value.value).includes("rem")
            if (small) context.report({ node: p, messageId: "small", data: { token: `fontSize ${p.value.value}` } })
          }
        }
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 3. No placeholder (hint) text                                       */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const noPlaceholderText = {
  meta: {
    type: "problem",
    docs: { description: "No placeholder or hint text in inputs" },
    schema: [],
    messages: {
      placeholder:
        "Placeholder text is hint text, and this UI has none. Fix: remove the `placeholder` prop. " +
        "Let the label, or the value itself, say what goes in the field. If the field has no visible label, " +
        "add one (or an `aria-label`) instead of a placeholder.",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.type !== "JSXIdentifier" || node.name.name !== "placeholder" || !node.value) return
        const strings = collectStrings(node.value)
        if (strings.some((s) => s.trim() !== "")) {
          context.report({ node, messageId: "placeholder" })
        }
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 4. No typed back arrow                                              */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const noUnicodeBackArrow = {
  meta: {
    type: "problem",
    docs: { description: "Back navigation uses BackLink, not a typed arrow character" },
    schema: [],
    messages: {
      arrow:
        "Do not type a ← character for back navigation. Fix: use the `BackLink` component " +
        "(`@workspace/ui/components/back-link`), for example " +
        '`<BackLink asChild label="Tools"><Link href="/tools" /></BackLink>`.',
    },
  },
  create(context) {
    const check = (node, text) => {
      if (typeof text === "string" && text.includes("←")) context.report({ node, messageId: "arrow" })
    }
    return {
      Literal: (node) => check(node, node.value),
      JSXText: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.cooked ?? node.value.raw),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 5. surface-shell is never clipped or shadowed                       */
/* ------------------------------------------------------------------ */

const CLIP_TOKENS = new Set([
  "overflow-hidden",
  "overflow-clip",
  "overflow-x-hidden",
  "overflow-y-hidden",
  "content-visibility-auto",
  "defer-below-fold-auto",
])

/** @type {Rule} */
export const noSurfaceShellClip = classTokenRule({
  description: "A surface-shell is never clipped (overflow, content-visibility) or shadowed",
  messages: {
    clip:
      "`surface-shell` is combined with `{{token}}`. Clipping a shell shaves off its border, inner ring and focus ring. " +
      "Fix: remove `{{token}}` from the shell, and clip the child that really paints outside it " +
      "(`surface-media-well` for screenshots and video). Do not add a wrapper just to clip.",
    shadow:
      "`surface-shell` is combined with `{{token}}`. Shells are flat, with no box-shadow. " +
      "Fix: remove the `shadow-*` class and rely on the hairline border (`border-border/60`).",
  },
  check: (set, tokens = [...set]) => {
    if (!set.has("surface-shell")) return []
    const clip = tokens.find((t) => CLIP_TOKENS.has(t) || /^\[content-visibility:/.test(t))
    if (clip) return [{ messageId: "clip", data: { token: clip } }]
    const shadow = tokens.find((t) => (t === "shadow" || t.startsWith("shadow-")) && t !== "shadow-none")
    if (shadow) return [{ messageId: "shadow", data: { token: shadow } }]
    return []
  },
})

/* ------------------------------------------------------------------ */
/* 6. DialKit touch override follows the DialKit styles                */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const dialkitTouchCss = {
  meta: {
    type: "problem",
    docs: { description: "dialkit/styles.css must be followed by @workspace/ui/dialkit-touch.css" },
    schema: [],
    messages: {
      missing:
        "`dialkit/styles.css` must be followed immediately by `import \"@workspace/ui/dialkit-touch.css\"`. " +
        "Fix: add that import on the very next line. It keeps empty slider tracks scrollable on touch screens. " +
        "Do not replace it with pointer listeners that call preventDefault().",
    },
  },
  create(context) {
    return {
      Program(program) {
        const body = program.body
        body.forEach((node, i) => {
          if (node.type !== "ImportDeclaration" || node.source.value !== "dialkit/styles.css") return
          const next = body[i + 1]
          const ok =
            next &&
            next.type === "ImportDeclaration" &&
            next.source.value === "@workspace/ui/dialkit-touch.css"
          if (!ok) context.report({ node, messageId: "missing" })
        })
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 7. No hard-coded hex colours in classes                             */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const noHardcodedHexClass = classTokenRule({
  description: "Use theme colour tokens, not [#hex] values, in Tailwind classes",
  messages: {
    hex:
      "`{{token}}` hard-codes a hex colour. Fix: use a theme colour such as `bg-primary`, `bg-background`, " +
      "`bg-card`, `border-border` or `text-muted-foreground`. If no token fits, ask Mangle before adding a hex value.",
  },
  check: (set, tokens = [...set]) => {
    const hit = tokens.find((t) => /^[a-z-]+-\[#[0-9a-fA-F]{3,8}\](\/\d+)?$/.test(t))
    return hit ? [{ messageId: "hex", data: { token: hit } }] : []
  },
})

/* ------------------------------------------------------------------ */
/* 8. Page width comes from PageShell                                  */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const noAdhocPageWidth = classTokenRule({
  description: "Page and layout files take their width from PageShell",
  messages: {
    width:
      "`{{token}}` is a one-off page width. Fix: wrap the page in `PageShell` " +
      "(`@workspace/ui/components/page-shell`) with `narrow`, `wide` or `full`, and remove this `max-w-*` wrapper.",
  },
  check: (set, tokens = [...set]) => {
    const hit = tokens.find((t) => /^max-w-(3xl|4xl|5xl|7xl)$/.test(t))
    return hit ? [{ messageId: "width", data: { token: hit } }] : []
  },
})

/* ------------------------------------------------------------------ */
/* 9. No blurred full-screen scrim over writing tools                  */
/* ------------------------------------------------------------------ */

/** @type {Rule} */
export const noBlurScrim = classTokenRule({
  description: "Writing tools do not cover the document with a blurred full-screen scrim",
  messages: {
    scrim:
      "`fixed inset-0` with `{{token}}` hides the document behind a blurred scrim. Writing tools must keep the draft visible. " +
      "Fix: dock the panel as a sibling column next to the editor (or a partial-height peek sheet on phones) " +
      "and drop the full-screen blur.",
  },
  check: (set, tokens = [...set]) => {
    if (!set.has("fixed") || !set.has("inset-0")) return []
    const blur = tokens.find((t) => t.startsWith("backdrop-blur"))
    return blur ? [{ messageId: "scrim", data: { token: blur } }] : []
  },
})

/* ------------------------------------------------------------------ */
/* 10. No dashes as punctuation in copy                                */
/* ------------------------------------------------------------------ */

const COPY_ATTRIBUTES = new Set(["title", "alt", "aria-label", "label", "description"])
const DASH_IN_COPY = /—|(^|\s)–(\s|$)/

/** @type {Rule} */
export const noDashInCopy = {
  meta: {
    type: "problem",
    docs: { description: "No em or spaced en dashes in user-facing copy" },
    schema: [],
    messages: {
      dash:
        "This copy uses a dash as punctuation. Fix: use a full stop or a comma instead, " +
        "and reword the sentence if it reads badly. Number ranges such as 2020–2024 are fine.",
    },
  },
  create(context) {
    return {
      JSXText(node) {
        if (DASH_IN_COPY.test(node.value)) context.report({ node, messageId: "dash" })
      },
      JSXAttribute(node) {
        if (node.name.type !== "JSXIdentifier" || !COPY_ATTRIBUTES.has(node.name.name) || !node.value) return
        if (collectStrings(node.value).some((s) => DASH_IN_COPY.test(s))) {
          context.report({ node, messageId: "dash" })
        }
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 11. Fade an SVG as one piece, never its stroke alone                */
/* ------------------------------------------------------------------ */

const ALPHA_HEX = /#(?:[0-9a-f]{4}|[0-9a-f]{8})(?![0-9a-f])/i
const ALPHA_LEGACY_FN = /\b(?:rgba|hsla)\(\s*[^)]*\)/gi
const ALPHA_SLASH_FN = /\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)\([^)]*\/\s*([\d.]+)(%?)\s*\)/gi

/** True when a colour string carries an alpha channel below 1. */
function hasAlphaColour(text) {
  if (ALPHA_HEX.test(text)) return true
  if (/color-mix\([^)]*transparent/i.test(text)) return true
  for (const m of text.matchAll(ALPHA_LEGACY_FN)) {
    const alpha = m[0].replace(/\)$/, "").split(/[,\s/]+/).filter(Boolean).pop()
    if (alpha !== "1" && alpha !== "100%") return true
  }
  for (const m of text.matchAll(ALPHA_SLASH_FN)) {
    const n = Number(m[1])
    if (!(m[2] ? n >= 100 : n >= 1)) return true
  }
  return false
}

function attrName(node) {
  if (node.name.type === "JSXIdentifier") return node.name.name
  if (node.name.type === "JSXNamespacedName") return `${node.name.namespace.name}:${node.name.name.name}`
  return null
}

function propKey(p) {
  if (p.type !== "Property" || p.computed) return null
  return p.key.type === "Identifier" ? p.key.name : p.key.type === "Literal" ? String(p.key.value) : null
}

const STROKE_OPACITY_NAMES = new Set(["strokeOpacity", "stroke-opacity"])

/** Which part of a stroke Tailwind token fades the stroke on its own, or null. */
function strokeFadeToken(token) {
  const t = token.replace(/^-/, "")
  if (/^stroke-opacity-/.test(t) || /^\[stroke-opacity:/.test(t)) return t
  if (/^\[stroke:/.test(t) && hasAlphaColour(t.replace(/_/g, " "))) return t
  if (!t.startsWith("stroke-")) return null
  let depth = 0
  let slash = -1
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "[" || t[i] === "(") depth++
    else if (t[i] === "]" || t[i] === ")") depth--
    else if (t[i] === "/" && depth === 0) slash = i
  }
  if (slash > 0) {
    const mod = t.slice(slash + 1).replace(/^\[|\]$/g, "")
    return mod === "100" || mod === "1" ? null : t
  }
  const m = /^stroke-\[(.+)\]$/.exec(t)
  if (m && hasAlphaColour(m[1].replace(/_/g, " "))) return t
  return null
}

const strokeFadeBase = classTokenRule({
  description: "Fade an SVG as a whole, never by lowering the opacity of its stroke alone",
  messages: {
    fade:
      "`{{token}}` fades the stroke on its own. Where two strokes overlap (the corners of an arrow, a crossing line) " +
      "the join shows through, and it looks broken. Fix: keep the stroke fully opaque and put the opacity on the whole " +
      "`<svg>` or on a wrapping `<g>` (for example `className=\"opacity-60\"` or `opacity={0.6}`), so the shape fades as one piece.",
  },
  check: (set, tokens = [...set]) => {
    const hit = tokens.map(strokeFadeToken).find(Boolean)
    return hit ? [{ messageId: "fade", data: { token: hit } }] : []
  },
})

/** @type {Rule} */
export const noStrokeOpacity = {
  ...strokeFadeBase,
  create(context) {
    const visitors = strokeFadeBase.create(context)
    const fade = (node, token) => context.report({ node, messageId: "fade", data: { token } })
    const isOpaque = (valueNode) => {
      const v = valueNode && valueNode.type === "JSXExpressionContainer" ? valueNode.expression : valueNode
      return Boolean(v && v.type === "Literal" && (v.value === 1 || v.value === "1"))
    }
    return {
      ...visitors,
      JSXAttribute(node) {
        const name = attrName(node)
        if (!name) return
        if (STROKE_OPACITY_NAMES.has(name)) {
          if (!isOpaque(node.value)) fade(node, name)
          return
        }
        if (name === "stroke" && node.value && collectStrings(node.value).some(hasAlphaColour)) {
          fade(node, "stroke with an alpha colour")
        }
      },
      Property(node) {
        const key = propKey(node)
        if (!key) return
        // Only objects passed as a JSX `style` prop are SVG/DOM styles. Other objects, such
        // as Google Maps polyline options, are not SVG and cannot be faded as a group.
        const container = node.parent && node.parent.parent
        const attr = container && container.parent
        const inStyle =
          container && container.type === "JSXExpressionContainer" && attr && attr.type === "JSXAttribute" && attrName(attr) === "style"
        if (!inStyle) return
        if (STROKE_OPACITY_NAMES.has(key)) {
          if (!(node.value.type === "Literal" && (node.value.value === 1 || node.value.value === "1"))) fade(node, key)
          return
        }
        if (key === "stroke" && collectStrings(node.value).some(hasAlphaColour)) {
          fade(node, "stroke with an alpha colour")
        }
      },
    }
  },
}

/* ------------------------------------------------------------------ */
/* 12. SVG stroke widths come from a token, not a loose number          */
/* ------------------------------------------------------------------ */

/** True when an expression is a plain number (or numeric string), possibly in a ternary or sum. */
function isLooseNumber(node) {
  if (!node) return false
  switch (node.type) {
    case "Literal":
      if (typeof node.value === "number") return node.value !== 0
      return typeof node.value === "string" && /^\s*\d*\.?\d+(px)?\s*$/.test(node.value) && parseFloat(node.value) !== 0
    case "TemplateLiteral":
      return node.expressions.length === 0 && isLooseNumber({ type: "Literal", value: node.quasis[0]?.value.cooked ?? "" })
    case "UnaryExpression":
      return isLooseNumber(node.argument)
    case "BinaryExpression":
      return isLooseNumber(node.left) && isLooseNumber(node.right)
    case "ConditionalExpression":
      return isLooseNumber(node.consequent) || isLooseNumber(node.alternate)
    case "LogicalExpression":
      return isLooseNumber(node.right)
    case "JSXExpressionContainer":
      return isLooseNumber(node.expression)
    default:
      return false
  }
}

function sourceOf(context, node) {
  return context.sourceCode.getText(node).replace(/^\{|\}$/g, "").slice(0, 40)
}

function widthToken(token) {
  const t = token.replace(/^-/, "")
  if (/^stroke-[1-9]\d*(\.\d+)?$/.test(t)) return t
  if (/^stroke-\[(?:length:)?\d*\.?\d+(px)?\]$/.test(t) && !/^stroke-\[(?:length:)?0+(px)?\]$/.test(t)) return t
  return null
}

const strokeTokenBase = classTokenRule({
  description: "Tailwind stroke widths come from the shared stroke token",
  messages: {
    width:
      "`{{token}}` is a loose stroke width. Strokes next to borders and hairline rules must look like the same weight. " +
      "Fix: use the shared stroke token (`stroke-[var(--stroke-width)]`, the width the borders use), " +
      "or a named stroke constant when the shape is deliberately heavier. If an arrow sits next to a rule, give both the same width.",
  },
  check: (set, tokens = [...set]) => {
    const hit = tokens.map(widthToken).find(Boolean)
    return hit ? [{ messageId: "width", data: { token: hit } }] : []
  },
})

/** @type {Rule} */
export const svgStrokeToken = {
  ...strokeTokenBase,
  meta: {
    ...strokeTokenBase.meta,
    messages: {
      ...strokeTokenBase.meta.messages,
      attr:
        "`strokeWidth{{value}}` is a loose number. Strokes next to borders and hairline rules must look like the same weight. " +
        "Fix: use the shared stroke token (`strokeWidth=\"var(--stroke-width)\"`, the width the borders use), " +
        "or a named stroke constant when the shape is deliberately heavier. If an arrow sits next to a rule, give both the same width.",
    },
  },
  create(context) {
    const visitors = strokeTokenBase.create(context)
    return {
      ...visitors,
      JSXAttribute(node) {
        const name = attrName(node)
        if (name !== "strokeWidth" && name !== "stroke-width") return
        if (isLooseNumber(node.value)) {
          context.report({ node, messageId: "attr", data: { value: `=${sourceOf(context, node.value)}` } })
        }
      },
      Property(node) {
        if (propKey(node) !== "strokeWidth" || !isLooseNumber(node.value)) return
        const obj = node.parent
        const container = obj && obj.parent
        const attr = container && container.parent
        const inStyle =
          container && container.type === "JSXExpressionContainer" && attr && attr.type === "JSXAttribute" && attrName(attr) === "style"
        if (inStyle) context.report({ node, messageId: "attr", data: { value: `: ${sourceOf(context, node.value)}` } })
      },
    }
  },
}
