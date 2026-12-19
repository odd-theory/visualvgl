import { describe, expect, it } from 'vitest';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import { starterProject } from '../../../../src/application/project/schema';

describe('LVGL source export', () => {
  it('exports per-state switch, slider and wheel color alpha', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'switch',
        name: 'Alpha switch',
        type: 'switch',
        fill: '#11223380',
        onFill: '#22334440',
        knobFill: '#33445520',
        activeKnobFill: '#44556610',
      },
      {
        ...base,
        id: 'slider',
        name: 'Alpha slider',
        type: 'slider',
        fill: '#11223380',
        stroke: '#00000000',
      },
      {
        ...base,
        id: 'wheel',
        name: 'Alpha wheel',
        type: 'carousel',
        carouselSelectedColor: '#11223380',
        carouselTextColor: '#44556640',
      },
    ];
    const output = generateLvgl(project),
      source = output.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_switch, 128, LV_PART_MAIN)');
    expect(source).toContain(
      'lv_obj_set_style_border_opa(alpha_switch, 64, LV_PART_MAIN | LV_STATE_CHECKED)',
    );
    expect(source).toContain(
      'lv_obj_set_style_bg_opa(alpha_switch, 64, LV_PART_INDICATOR | LV_STATE_CHECKED)',
    );
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_switch, 32, LV_PART_KNOB)');
    expect(source).toContain(
      'lv_obj_set_style_bg_opa(alpha_switch, 16, LV_PART_KNOB | LV_STATE_CHECKED)',
    );
    expect(source).toContain(
      'lv_obj_set_style_bg_color(alpha_slider, lv_color_hex(0x3B4248), LV_PART_MAIN)',
    );
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_slider, 128, LV_PART_INDICATOR)');
    expect(source).toContain('(i == index ? 128 : 64)');
    expect(output.warnings.some((warning) => warning.includes('Alpha channel on Alpha'))).toBe(
      false,
    );
  });
  it('exports non-circular ellipses as sampled geometry rather than rounded rectangles', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'ellipse',
        name: 'Wide ellipse',
        type: 'circle',
        w: 100,
        h: 40,
        rotation: 30,
        fill: '#ff00ff',
        stroke: '#00000000',
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_line_create');
    expect(source).toContain('lv_draw_triangle(layer, &triangle)');
    expect(source).toContain('lv_obj_set_style_transform_rotation(wide_ellipse, 300');
    expect(
      result.warnings.some((warning) => warning.includes('Ellipse Wide ellipse is approximated')),
    ).toBe(true);
    expect(
      result.warnings.some((warning) => warning.includes('rounded rectangle approximation')),
    ).toBe(false);
  });
  it('adaptively samples curved lines according to their size and reports approximation', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'large',
        name: 'Large curve',
        type: 'line',
        lineStartX: 0,
        lineStartY: 0,
        lineEndX: 9000,
        lineEndY: 0,
        lineCurve: 4000,
      },
      {
        ...base,
        id: 'small',
        name: 'Small curve',
        type: 'line',
        lineStartX: 0,
        lineStartY: 0,
        lineEndX: 10,
        lineEndY: 0,
        lineCurve: 1,
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    const large = Number(source.match(/large_curve_points\[(\d+)\]/)?.[1]);
    const small = Number(source.match(/small_curve_points\[(\d+)\]/)?.[1]);
    expect(large).toBeGreaterThan(25);
    expect(small).toBeGreaterThan(2);
    expect(small).toBeLessThan(large);
    expect(
      result.warnings.some((warning) =>
        warning.includes('Curved line Large curve is adaptively sampled'),
      ),
    ).toBe(true);
  });
  it('emits independent color alpha for primitives and button states', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'rect',
        name: 'Alpha rect',
        type: 'rect',
        opacity: 0.5,
        fill: '#ff000080',
        stroke: '#00ff0040',
      },
      { ...base, id: 'text', name: 'Alpha text', type: 'text', opacity: 0.5, fill: '#ff000080' },
      { ...base, id: 'line', name: 'Alpha line', type: 'line', opacity: 0.5, stroke: '#00ff0040' },
      {
        ...base,
        id: 'button',
        name: 'Alpha button',
        type: 'button',
        opacity: 0.5,
        fill: '#ff000080',
        pressedFill: '#0000ff40',
        stroke: '#00ff0040',
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_rect, 64, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_border_opa(alpha_rect, 32, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_text_opa(alpha_text, 64, 0)');
    expect(source).toContain('lv_obj_set_style_line_opa(alpha_line, 32, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_button, 64, 0)');
    expect(source).toContain('lv_obj_set_style_bg_opa(alpha_button, 32, LV_STATE_PRESSED)');
    expect(result.warnings.some((warning) => warning.includes('Alpha channel on Alpha'))).toBe(
      false,
    );
  });
  it('applies per-color alpha to polygon and path fills and strokes', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'alpha-poly',
        name: 'Alpha poly',
        type: 'polygon',
        opacity: 0.5,
        fill: '#ff000080',
        stroke: '#00ff0040',
        polygonPoints: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 10, y: 20 },
        ],
      },
      {
        ...base,
        id: 'alpha-path',
        name: 'Alpha path',
        type: 'path',
        opacity: 0.5,
        fill: '#ff000080',
        stroke: '#00ff0040',
        closed: true,
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
          { x: 20, y: 0, inX: 20, inY: 0, outX: 20, outY: 0, smooth: false },
          { x: 10, y: 20, inX: 10, inY: 20, outX: 10, outY: 20, smooth: false },
        ],
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_line_opa(alpha_poly, 32, LV_PART_MAIN)');
    expect(source).toContain('dsc.opa = (lv_opa_t)((32u *');
    expect(source.match(/VISUALVGL_TRIANGLE_OPA\(triangle, \(lv_opa_t\)\(\(64u \*/g)).toHaveLength(
      2,
    );
    expect(result.warnings.some((warning) => warning.includes('Alpha channel on Alpha'))).toBe(
      false,
    );
  });
  it('preserves zero-width vector strokes and diagnoses fractional widths', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements = [
      { ...base, id: 'line', name: 'Zero line', type: 'line', strokeWidth: 0 },
      {
        ...base,
        id: 'polygon',
        name: 'Zero polygon',
        type: 'polygon',
        strokeStyle: 'dotted',
        strokeWidth: 0,
        polygonPoints: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 10, y: 20 },
        ],
      },
      {
        ...base,
        id: 'path',
        name: 'Zero path',
        type: 'path',
        strokeWidth: 0,
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
          { x: 20, y: 20, inX: 20, inY: 20, outX: 20, outY: 20, smooth: false },
        ],
      },
      { ...base, id: 'fraction', name: 'Fraction', type: 'line', strokeWidth: 1.5 },
    ];
    const result = generateLvgl(project);
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_line_width(zero_line, 0, LV_PART_MAIN)',
    );
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_line_width(zero_polygon, 0, LV_PART_MAIN)',
    );
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_line_rounded(zero_polygon, true, LV_PART_MAIN)',
    );
    expect(result.warnings.some((warning) => warning.includes('Dashed polygon Zero polygon'))).toBe(
      true,
    );
    expect(result.files['visualvgl_ui.c']).toContain('dsc.width = 0;');
    expect(result.warnings).toContain(
      'Stroke width on Fraction is rounded to whole pixels in LVGL.',
    );
  });
  it('exports wheel selection with integer binding and value-change events', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.variables.push({ name: 'choice', type: 'integer', value: 0, min: 0, max: 2 });
    project.screens[0].elements.push({
      ...base,
      id: 'wheel',
      name: 'Wheel',
      type: 'carousel',
      carouselItems: ['One', 'Two', 'Three'],
      variable: 'choice',
      interactions: [
        {
          id: 'changed',
          trigger: 'valueChanged',
          conditions: [],
          actions: [{ type: 'callback', name: 'changed' }],
        },
      ],
    });
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain('LV_EVENT_PRESSING');
    expect(output.files['visualvgl_ui.c']).toContain('visualvgl_set_choice(index)');
    expect(output.files['visualvgl_ui.c']).toContain('LV_EVENT_VALUE_CHANGED');
    expect(output.files['visualvgl_ui.c']).toMatch(
      /if \(notify && wheel_\w+_index != previous\) lv_obj_send_event/,
    );
    expect(output.files['visualvgl_ui.c']).toContain('lv_obj_set_style_transform_scale_x');
    expect(
      output.warnings.some((warning) => warning.includes('Selection snaps in discrete steps')),
    ).toBe(true);
    project.variables.find((variable) => variable.name === 'choice')!.type = 'float';
    expect(() => generateLvgl(project)).toThrow('carousel cannot export a float binding');
  });
  it('reserves generated helper prefixes for user layer names', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push({
      ...base,
      id: 'collision',
      name: 'wheel_screen_item_set',
      type: 'rect',
    });
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain(
      'lv_obj_t * layer_wheel_screen_item_set',
    );
  });
  it('updates bound gauge colors using the raw input threshold', () => {
    const project = structuredClone(starterProject);
    const arc = project.screens[0].elements.find((element) => element.type === 'arc')!;
    arc.valueThreshold = { at: 75, color: '#ff0000' };
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain('value) >= 75.0 ? lv_color_hex(0xFF0000)');
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_arc_color(binding_screen_1_el_arc',
    );
    arc.variable = undefined;
    expect(() => generateLvgl(project)).toThrow('color threshold requires');
  });
  it('updates gauge threshold color opacity and emits independent arc track opacity', () => {
    const project = structuredClone(starterProject);
    const arc = project.screens[0].elements.find((element) => element.type === 'arc')!;
    arc.fill = '#00ff0080';
    arc.stroke = '#ffffff40';
    arc.valueThreshold = { at: 75, color: '#ff000020' };
    const output = generateLvgl(project),
      source = output.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_arc_opa(progress_arc, 64, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_arc_opa(progress_arc, 128, LV_PART_INDICATOR)');
    expect(source).toContain('>= 75.0 ? 32 : 128)');
    expect(source).toContain('lv_obj_set_style_arc_opa(binding_screen_1_el_arc');
    expect(
      output.warnings.some((warning) => warning.includes('Alpha channel on Progress Arc')),
    ).toBe(false);
  });
  it('rotates line and polygon objects around their original layer centers', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push(
      {
        ...base,
        id: 'rot-line',
        name: 'Rot line',
        type: 'line',
        w: 100,
        h: 20,
        lineStartX: 10,
        lineStartY: 10,
        lineEndX: 90,
        lineEndY: 10,
        strokeWidth: 2,
        rotation: 90,
      },
      {
        ...base,
        id: 'rot-poly',
        name: 'Rot poly',
        type: 'polygon',
        w: 100,
        h: 100,
        polygonPoints: [
          { x: 10, y: 20 },
          { x: 90, y: 20 },
          { x: 50, y: 80 },
        ],
        strokeWidth: 2,
        rotation: 45,
      },
    );
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_pivot_x(rot_line, 42, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_pivot_y(rot_line, 2, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_pivot_x(rot_poly, 42, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_rotation(rot_poly, 450, LV_PART_MAIN)',
    );
  });
  it('matches the editor default round line caps and approximates square caps', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push(
      { ...base, id: 'round-line', name: 'Round line', type: 'line', lineCap: undefined },
      {
        ...base,
        id: 'square-line',
        name: 'Square line',
        type: 'line',
        lineCap: 'square',
        strokeWidth: 8,
      },
    );
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_line_rounded(round_line, true, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_line_rounded(square_line, false, LV_PART_MAIN)',
    );
    expect(
      output.warnings.some((warning) =>
        warning.includes('Square line caps on Square line use extended endpoints'),
      ),
    ).toBe(true);
  });
  it('exports supported native-object rotation with an explicit transform warning', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push({
      ...base,
      id: 'rotated',
      name: 'Rotated',
      type: 'rect',
      w: 80,
      h: 20,
      rotation: 45.06,
    });
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_pivot_x(rotated, 40, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_pivot_y(rotated, 10, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_transform_rotation(rotated, 451, LV_PART_MAIN)',
    );
    expect(
      output.warnings.some((warning) => warning.includes('verify target transform support')),
    ).toBe(true);
  });
  it('exports supported nested frame gradients and reports unsupported gradients', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push({
      ...base,
      id: 'nested-frame',
      name: 'Nested frame',
      type: 'group',
      frameShape: 'rectangular',
      rotation: 15,
      fill: '#ff0000',
      fillGradient: {
        type: 'linear',
        stops: [
          { offset: 0, color: '#ff0000' },
          { offset: 1, color: '#0000ff' },
        ],
      },
    });
    const output = generateLvgl(project);
    expect(
      output.warnings.some((warning) => warning.includes('Rotation on nested frame Nested frame')),
    ).toBe(true);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_bg_color(nested_frame, lv_color_hex(0xFF0000), LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_bg_grad_dir(nested_frame, LV_GRAD_DIR_HOR, LV_PART_MAIN)',
    );
    project.screens[0].elements.at(-1)!.fillGradient!.type = 'radial';
    expect(
      generateLvgl(project).warnings.some((warning) =>
        warning.includes('Gradient on nested frame Nested frame'),
      ),
    ).toBe(true);
  });
  it('applies arc opacity to the track, indicator and optional value label', () => {
    const project = structuredClone(starterProject);
    const arc = project.screens[0].elements.find((item) => item.type === 'arc')!;
    arc.opacity = 0.5;
    arc.arcShowValue = true;
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_opa(progress_arc, 128, LV_PART_MAIN)');
    expect(source).not.toContain('lv_obj_set_style_arc_opa(progress_arc, 128, LV_PART_INDICATOR)');
  });
  it('makes layers with focus flows focusable in LVGL', () => {
    const project = structuredClone(starterProject);
    const label = project.screens[0].elements.find((item) => item.type === 'text')!;
    label.interactions = [
      {
        id: 'focus',
        trigger: 'focus',
        conditions: [],
        actions: [{ type: 'callback', name: 'focused' }],
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('VISUALVGL_SET_CLICKABLE(welcome, true)');
    expect(source).toContain('VISUALVGL_SET_CLICK_FOCUSABLE(welcome, true)');
    expect(source).toContain('LV_EVENT_FOCUSED');
  });
  it('reports hardware integration required by exported actions', () => {
    const project = structuredClone(starterProject);
    const button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'hardware',
        trigger: 'tap',
        conditions: [],
        actions: [
          { type: 'playSound', assetId: 'confirm' },
          { type: 'gpio', pin: 4, value: true },
          { type: 'hardwareEvent', name: 'wake' },
        ],
      },
    ];
    const output = generateLvgl(project);
    expect(output.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('visualvgl_play_sound'),
        expect.stringContaining('visualvgl_gpio_write'),
        expect.stringContaining('visualvgl_emit_hardware_event'),
      ]),
    );
    expect(output.files['visualvgl_ui.c']).toContain('visualvgl_play_sound("confirm")');
    expect(output.files['visualvgl_ui.c']).toContain('visualvgl_gpio_write(4u, true)');
  });
  it('requests the closest built-in LVGL font with an explicit fallback warning', () => {
    const project = structuredClone(starterProject);
    const label = project.screens[0].elements.find((element) => element.type === 'text')!;
    label.fontSize = 23;
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain('#if LV_FONT_MONTSERRAT_22');
    expect(output.files['visualvgl_ui.c']).toContain('&lv_font_montserrat_22');
    expect(
      output.warnings.some(
        (warning) =>
          warning.includes('nearest to 23px') && warning.includes('LV_FONT_MONTSERRAT_22'),
      ),
    ).toBe(true);
  });
  it('inherits group opacity through native and custom-drawn descendants', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const group = {
      ...base,
      id: 'alpha-group',
      name: 'Alpha group',
      type: 'group' as const,
      opacity: 0.5,
    };
    const nested = {
      ...group,
      id: 'nested-group',
      name: 'Nested group',
      parentId: group.id,
      opacity: 0.5,
    };
    const rect = {
      ...base,
      id: 'alpha-rect',
      name: 'Alpha rect',
      type: 'rect' as const,
      parentId: nested.id,
    };
    const slider = {
      ...base,
      id: 'alpha-slider',
      name: 'Alpha slider',
      type: 'slider' as const,
      parentId: nested.id,
      opacity: 0.5,
    };
    const path = {
      ...base,
      id: 'alpha-path',
      name: 'Alpha path',
      type: 'path' as const,
      parentId: nested.id,
      pathNodes: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 10, outY: 0, smooth: false },
        { x: 20, y: 20, inX: 10, inY: 20, outX: 20, outY: 20, smooth: false },
      ],
    };
    project.screens[0].elements.push(group, nested, rect, slider, path);
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_opa(alpha_group, 128, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_opa(nested_group, 128, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_opa(alpha_slider, 128, LV_PART_MAIN)',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_obj_get_style_opa_recursive(obj, LV_PART_MAIN)',
    );
    expect(output.warnings).not.toContain(
      'Opacity on group Alpha group is not included in LVGL export.',
    );
  });
  it('excludes design workspaces and blocks navigation to them', () => {
    const project = structuredClone(starterProject);
    project.screens.push({
      id: 'assets',
      name: 'Components',
      kind: 'workspace',
      elements: [{ ...project.screens[0].elements[0], id: 'source', text: 'WORKSPACE_ONLY' }],
    });
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).not.toContain('WORKSPACE_ONLY');
    expect(output.files['visualvgl_ui.c']).not.toContain('create_components');
    const button = project.screens[0].elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'nav',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'navigate', screenId: 'assets' }],
      },
    ];
    expect(() => generateLvgl(project)).toThrow('is missing or ambiguous');
  });
  it('omits workspace component sources from LVGL output', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements.push({
      ...project.screens[0].elements[0],
      id: 'source-only',
      name: 'Source only',
      text: 'SOURCE_ONLY',
      designOnly: true,
    });
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).not.toContain('SOURCE_ONLY');
  });
  it('generates deterministic LVGL 9 project files for the starter', () => {
    const first = generateLvgl(starterProject),
      second = generateLvgl(starterProject);
    expect(first.files['visualvgl_ui.c']).toBe(second.files['visualvgl_ui.c']);
    expect(first.files['visualvgl_ui.c']).toContain('lv_arc_create');
    expect(first.files['visualvgl_ui.c']).toContain('lv_button_create');
    expect(first.files['visualvgl_ui.h']).toContain('visualvgl_init');
  });
  it('generates numeric range checks and rejects invalid range defaults', () => {
    const project = structuredClone(starterProject);
    project.variables.push({ name: 'temperature', type: 'float', value: 20, min: -10, max: 50 });
    const integration = generateLvgl(project).files['visualvgl_integration.c'];
    expect(integration).toContain('if (value < 0) value = 0;');
    expect(integration).toContain('if (value > 100) value = 100;');
    expect(integration).toContain('if (!isfinite(value)) return;');
    expect(integration).toContain('if (value < -10.0) value = -10.0;');
    project.variables[0].value = 101;
    expect(() => generateLvgl(project)).toThrow('outside its declared range');
  });
  it('generates typed string and enum bindings without exporting design tokens as numbers', () => {
    const project = structuredClone(starterProject);
    project.variables.push(
      { name: 'mode', type: 'enum', value: 'Drive', options: ['Drive', 'Park'] },
      { name: 'message', type: 'string', value: 'Ready' },
      { name: 'accent', type: 'string', value: '#abcdef', category: 'token', tokenType: 'color' },
    );
    const label = project.screens[0].elements.find((element) => element.type === 'text')!;
    label.variable = 'message';
    const button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [{ variable: 'mode', operator: 'eq', value: 'Drive' }],
        actions: [{ type: 'setVariable', variable: 'mode', value: 'Park' }],
      },
    ];
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.h']).toContain(
      'bool visualvgl_set_message(const char * value)',
    );
    expect(output.files['visualvgl_integration.c']).toContain('length >= sizeof(value_message)');
    expect(output.files['visualvgl_integration.c']).toContain('strcmp(value, "Drive") != 0');
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_label_set_text(binding_screen_1_el_title, value)',
    );
    expect(output.files['visualvgl_ui.c']).toContain('strcmp(visualvgl_get_mode(), "Drive") == 0');
    expect(output.files['visualvgl_ui.h']).not.toContain('visualvgl_get_accent');
  });
  it('rejects oversized text values instead of truncating initial data', () => {
    const project = structuredClone(starterProject);
    project.variables.push({ name: 'message', type: 'string', value: 'x'.repeat(256) });
    expect(() => generateLvgl(project)).toThrow('at most 255 UTF-8 bytes');
  });
  it('connects runtime variable setters to generated arc and label updates', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements.find((element) => element.type === 'arc')!.arcShowValue = true;
    project.screens[0].elements.find((element) => element.type === 'text')!.variable = 'level';
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_arc_set_value(binding_screen_1_el_arc, (int32_t)(value))',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_label_set_text_fmt(binding_screen_1_el_title',
    );
    expect(output.files['visualvgl_ui.c']).toContain(
      'lv_label_set_text_fmt(binding_screen_1_el_arc_value',
    );
    expect(output.files['visualvgl_integration.c']).toContain('visualvgl_refresh_level(value)');
  });
  it('exports sliders as native LVGL controls', () => {
    const project = {
      ...starterProject,
      screens: [
        {
          ...starterProject.screens[0],
          elements: [{ ...starterProject.screens[0].elements[0], type: 'slider' as const }],
        },
      ],
    };
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('lv_slider_create');
  });
  it('does not disguise arbitrary SVG path strings as LVGL rectangles', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements = [
      {
        ...project.screens[0].elements[0],
        id: 'custom-path',
        name: 'Custom path',
        type: 'path',
        pathData: 'M 0 0 L 20 20',
      },
    ];
    const output = generateLvgl(project);
    expect(output.warnings.join(' ')).toContain(
      'Vector path Custom path has no editable Bézier nodes',
    );
    expect(output.files['visualvgl_ui.c']).not.toContain('custom_path = lv_obj_create');
  });
  it('emits editable Bezier paths through real LVGL draw callbacks', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements = [
      {
        ...project.screens[0].elements[0],
        id: 'vector-path',
        name: 'Vector path',
        type: 'path',
        x: 20,
        y: 30,
        w: 100,
        h: 80,
        stroke: '#ff0000',
        strokeWidth: 3,
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 20, outY: 0, smooth: true },
          { x: 100, y: 80, inX: 80, inY: 80, outX: 100, outY: 80, smooth: true },
        ],
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_draw_line(layer, &dsc)');
    expect(source).toContain('LV_EVENT_DRAW_MAIN');
    expect(source).toContain('draw_path_home_vector_path');
    expect(source).not.toContain('not emitted to C');
  });
  it('rotates resized paths about the same unscaled bounds center as the canvas', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'rotated-path',
        name: 'Rotated path',
        type: 'path',
        x: 20,
        y: 30,
        w: 200,
        h: 100,
        scaleX: 2,
        scaleY: 1,
        rotation: 90,
        strokeWidth: 0,
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
          { x: 100, y: 0, inX: 100, inY: 0, outX: 100, outY: 0, smooth: false },
        ],
      },
    ];
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain(
      'lv_obj_set_pos(rotated_path, 168, -22)',
    );
  });
  it('emits polygon and closed-path fills as LVGL triangles', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'polyfill',
        name: 'Filled polygon',
        type: 'polygon',
        fill: '#0088ff',
        stroke: '#00000000',
        polygonPoints: [
          { x: 0, y: 0 },
          { x: 80, y: 0 },
          { x: 40, y: 60 },
        ],
      },
      {
        ...base,
        id: 'pathfill',
        name: 'Filled path',
        type: 'path',
        closed: true,
        fill: '#aa5522',
        stroke: '#00000000',
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
          { x: 100, y: 0, inX: 100, inY: 0, outX: 100, outY: 0, smooth: false },
          { x: 50, y: 100, inX: 50, inY: 100, outX: 50, outY: 100, smooth: false },
        ],
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_draw_triangle(layer, &triangle)');
    expect(source).toContain('LV_EVENT_DRAW_MAIN_BEGIN');
    expect(source).toContain('lv_color_hex(0x0088FF)');
    expect(source).toContain('lv_color_hex(0xAA5522)');
    expect(result.warnings.join(' ')).toContain('sampled Bézier contour');
    project.variables.push({
      name: 'pathColor',
      type: 'string',
      category: 'token',
      tokenType: 'color',
      value: '#123456',
    });
    project.screens[0].elements[1].fill = '#00000000';
    project.screens[0].elements[1].fillVariable = 'pathColor';
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('lv_color_hex(0x123456)');
  });
  it('reports unsupported self-intersecting fills', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'cross',
        name: 'Cross',
        type: 'polygon',
        fill: '#ff0000',
        polygonPoints: [
          { x: 0, y: 0 },
          { x: 20, y: 20 },
          { x: 0, y: 20 },
          { x: 20, y: 0 },
        ],
      },
    ];
    expect(generateLvgl(project).warnings.join(' ')).toContain('self-intersecting');
  });
  it('emits styled lines and polygon outlines using LVGL line widgets', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements = [
      {
        ...project.screens[0].elements[0],
        id: 'dash-line',
        name: 'Dash line',
        type: 'line',
        x: 20,
        y: 30,
        w: 80,
        h: 30,
        lineStartX: 0,
        lineStartY: 0,
        lineEndX: 80,
        lineEndY: 30,
        lineCurve: 12,
        lineCap: 'round',
        strokeStyle: 'dashed',
        strokeWidth: 4,
        stroke: '#ff0000',
        fill: '#00000000',
      },
      {
        ...project.screens[0].elements[0],
        id: 'poly',
        name: 'Triangle',
        type: 'polygon',
        x: 10,
        y: 10,
        w: 50,
        h: 50,
        polygonPoints: [
          { x: 25, y: 0 },
          { x: 50, y: 50 },
          { x: 0, y: 50 },
        ],
        fill: '#00000000',
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_line_create');
    expect(source).toContain('lv_obj_set_style_line_dash_width(dash_line');
    expect(source).toContain('triangle_points');
  });
  it('rounds fractional widget geometry explicitly and reports the approximation', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'fraction',
        name: 'Fraction',
        type: 'rect',
        x: 10.3,
        y: 20.7,
        w: 30.6,
        h: 40.2,
      },
    ];
    const result = generateLvgl(project);
    expect(result.files['visualvgl_ui.c']).toContain('lv_obj_set_pos(fraction, 10, 21)');
    expect(result.files['visualvgl_ui.c']).toContain('lv_obj_set_size(fraction, 31, 40)');
    expect(result.warnings.join(' ')).toContain('rounded to whole pixels');
  });
  it('exports gauge arcs without a native knob or unintended touch input', () => {
    const source = generateLvgl(structuredClone(starterProject)).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_remove_style(progress_arc, NULL, LV_PART_KNOB)');
    expect(source).toContain('VISUALVGL_SET_CLICKABLE(progress_arc, false)');
  });
  it('exports a mapped numeric line as a live rotating needle', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'needle',
        name: 'Needle',
        type: 'line',
        x: 100,
        y: 100,
        w: 100,
        h: 10,
        lineStartX: 0,
        lineStartY: 5,
        lineEndX: 100,
        lineEndY: 5,
        variable: 'level',
        bindingMap: { inputMin: 0, inputMax: 100, outputMin: -135, outputMax: 135, clamp: true },
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_transform_pivot_x(needle');
    expect(source).toContain('lv_obj_set_style_transform_rotation(binding_screen_1_needle');
    expect(source).toContain('fmod(');
    project.screens[0].elements[0].rotation = 10;
    expect(() => generateLvgl(project)).toThrow('Set the line rotation to 0');
  });
  it('exports supported axis-aligned gradients and warns about unsupported gradients', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'gradient',
        name: 'Gradient',
        type: 'rect',
        fillGradient: {
          type: 'linear',
          angle: 180,
          stops: [
            { offset: 0.2, color: '#ff0000' },
            { offset: 0.8, color: '#0000ff' },
          ],
        },
      },
    ];
    let result = generateLvgl(project);
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_bg_grad_dir(gradient, LV_GRAD_DIR_HOR',
    );
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_set_style_bg_color(gradient, lv_color_hex(0x0000FF)',
    );
    expect(result.warnings.join(' ')).not.toContain('gradient on Gradient is not emitted');
    project.screens[0].elements[0].fillGradient!.angle = 45;
    result = generateLvgl(project);
    expect(result.warnings.join(' ')).toContain('gradient on Gradient is not emitted');
  });
  it('allocates distinct safe C identifiers for colliding IDs and reserved names', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const interaction = {
      id: 'tap',
      trigger: 'tap' as const,
      conditions: [],
      actions: [{ type: 'setVariable' as const, variable: 'level', value: 1 }],
    };
    project.screens[0].elements = [
      { ...base, id: 'x-y', name: 'return', interactions: [interaction] },
      { ...base, id: 'x_y', name: 'lv_label_create', interactions: [interaction] },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_t * layer_return');
    expect(source).toContain('lv_obj_t * layer_lv_label_create');
    expect(source).toContain('interaction_home_x_y_0');
    expect(source).toContain('interaction_home_x_y_2_0');
    project.screens[0].elements.reverse();
    const reordered = generateLvgl(project).files['visualvgl_ui.c'];
    expect(reordered).toContain('interaction_home_x_y_0');
    expect(reordered).toContain('interaction_home_x_y_2_0');
  });
  it('creates nested parents before children and uses parent-relative geometry', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const group = {
      ...base,
      id: 'group',
      name: 'Parent group',
      type: 'group' as const,
      x: 100,
      y: 100,
      w: 120,
      h: 80,
    };
    const child = {
      ...base,
      id: 'child',
      name: 'Child label',
      parentId: 'group',
      x: 180,
      y: 120,
      w: 50,
      h: 20,
    };
    project.screens[0].elements = [child, group];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source.indexOf('lv_obj_t * parent_group')).toBeLessThan(
      source.indexOf('lv_obj_t * child_label'),
    );
    expect(source).toContain('lv_label_create(parent_group)');
    expect(source).toContain('lv_obj_set_pos(child_label, 80, 30 - lv_font_get_line_height');
    expect(source).toContain('VISUALVGL_SET_OVERFLOW_VISIBLE(parent_group, true)');
  });
  it('keeps hidden group contents in a transparent parent container', () => {
    const project = structuredClone(starterProject),
      child = project.screens[0].elements[0];
    child.parentId = 'hidden-group';
    project.screens[0].elements.unshift({
      ...child,
      id: 'hidden-group',
      name: 'Hidden group',
      type: 'group',
      parentId: undefined,
      visible: false,
    });
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_remove_style_all(hidden_group)');
    expect(source).toContain('VISUALVGL_SET_HIDDEN(hidden_group, true)');
    expect(source).toContain('lv_label_create(hidden_group)');
  });
  it('emits real LVGL screen navigation callbacks', () => {
    const project = structuredClone(starterProject);
    project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
    project.screens[0].elements.find((e) => e.name === 'Open Settings')!.action = 'Settings';
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_screen_load(screen_settings)');
    expect(source).toContain('LV_EVENT_CLICKED');
  });
  it('emits event callbacks for supported interaction conditions and actions', () => {
    const project = structuredClone(starterProject);
    project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
    const button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [{ variable: 'level', operator: 'gte', value: 50 }],
        actions: [
          { type: 'setVariable', variable: 'level', value: 70 },
          { type: 'navigate', screenId: 'settings' },
          { type: 'gpio', pin: 4, value: true },
        ],
      },
    ];
    const output = generateLvgl(project),
      source = output.files['visualvgl_ui.c'];
    expect(source).toContain('LV_EVENT_CLICKED');
    expect(source).toContain('visualvgl_get_level() >= 50.0');
    expect(source).toContain('visualvgl_set_level(70.0)');
    expect(source).toContain('lv_screen_load(screen_settings)');
    expect(source).toContain('visualvgl_gpio_write(4u, true)');
    expect(output.files['visualvgl_ui.h']).toContain('void visualvgl_set_level(int32_t value);');
    expect(output.warnings.join(' ')).not.toContain('not emitted by the LVGL compiler');
    expect(output.warnings.join(' ')).not.toContain('Action for flow');
  });
  it('blocks unsupported conditions rather than emitting unconditional actions', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    project.variables.push({ name: 'mode', type: 'string', value: 'park' });
    button.interactions = [
      {
        id: 'guarded',
        trigger: 'tap',
        conditions: [{ variable: 'mode', operator: 'gt', value: 'park' }],
        actions: [{ type: 'gpio', pin: 4, value: true }],
      },
    ];
    expect(() => generateLvgl(project)).toThrow('Condition on mode cannot be exported');
  });
  it('rejects screen and variable names that collide as C symbols', () => {
    const project = structuredClone(starterProject);
    project.screens.push(
      { id: 'one', name: 'A-B', elements: [] },
      { id: 'two', name: 'A B', elements: [] },
    );
    expect(() => generateLvgl(project)).toThrow('duplicate C identifiers');
  });
  it('uses the stored starting screen independent of page order', () => {
    const project = structuredClone(starterProject);
    project.screens.unshift({ id: 'settings', name: 'Settings', elements: [] });
    project.startScreenId = 'screen-1';
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('lv_screen_load(screen_home);');
  });
  it('connects slider and switch changes back to their bound variables', () => {
    const project = structuredClone(starterProject);
    project.variables.push({ name: 'enabled', type: 'boolean', value: false });
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push(
      { ...base, id: 'slider', name: 'Slider', type: 'slider', variable: 'level' },
      { ...base, id: 'switch', name: 'Switch', type: 'switch', variable: 'enabled' },
    );
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_slider_get_value(lv_event_get_target(e))');
    expect(source).toContain('visualvgl_set_level((double)lv_slider_get_value');
    expect(source).toContain('lv_obj_has_state(lv_event_get_target(e), LV_STATE_CHECKED)');
    expect(source).toContain(
      'lv_slider_set_value(binding_screen_1_slider, (int32_t)value, LV_ANIM_OFF)',
    );
  });
  it('emits visibility actions targeting a group', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((item) => item.type === 'button')!,
      target = project.screens[0].elements[0];
    target.type = 'group';
    button.interactions = [
      {
        id: 'visibility',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: target.id, visible: true }],
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('VISUALVGL_SET_HIDDEN(visibility_home_0, false)');
  });
  it('creates hidden targets and emits visibility actions', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: 'el-title', visible: false }],
      },
    ];
    project.screens[0].elements.find((element) => element.id === 'el-title')!.visible = false;
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('VISUALVGL_SET_HIDDEN(welcome, true)');
    expect(source).toContain('VISUALVGL_SET_HIDDEN(visibility_home_0, true)');
  });
  it('compiles linked component instances into ordinary LVGL objects', () => {
    const project = structuredClone(starterProject);
    const button = project.screens[0].elements.find((e) => e.name === 'Open Settings')!;
    project.components.push({
      id: 'component-button',
      name: 'Settings button',
      properties: {},
      element: { ...button, id: 'component-source', x: 0, y: 0, action: 'Settings' },
    });
    project.screens[0].elements = [
      {
        ...button,
        id: 'button-instance',
        componentId: 'component-button',
        action: undefined,
        overrides: { action: 'Settings' },
      },
    ];
    project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
    const output = generateLvgl(project);
    expect(output.files['visualvgl_ui.c']).toContain('lv_button_create');
    expect(output.files['visualvgl_ui.c']).toContain('lv_screen_load(screen_settings)');
  });
  it('exports named hardware input dispatch for the active screen', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    label.interactions = [
      {
        id: 'input',
        trigger: 'hardwareEvent',
        eventName: 'button_a',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 20 }],
      },
    ];
    const result = generateLvgl(project);
    expect(result.files['visualvgl_ui.h']).toContain('visualvgl_dispatch_hardware_event');
    expect(result.files['visualvgl_ui.c']).toContain('strcmp(name, "button_a")');
  });
  it('emits timers that start and stop with their screen', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    label.interactions = [
      {
        id: 'timer',
        trigger: 'timer',
        intervalMs: 250,
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 20 }],
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_timer_create(interaction_home_el_title_0, 250, NULL)');
    expect(source).toContain('LV_EVENT_SCREEN_UNLOADED');
  });
  it('keeps screen-loaded flows on initially hidden layers', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    label.visible = false;
    label.interactions = [
      {
        id: 'load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 25 }],
      },
    ];
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('LV_EVENT_SCREEN_LOADED');
    expect(source).toContain('VISUALVGL_SET_HIDDEN(welcome, true)');
  });
  it('attaches screen-loaded flows to the generated screen', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    label.interactions = [
      {
        id: 'load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 25 }],
      },
    ];
    const result = generateLvgl(project);
    expect(result.files['visualvgl_ui.c']).toContain(
      'lv_obj_add_event_cb(screen_home, interaction_home_el_title_0, LV_EVENT_SCREEN_LOADED, NULL)',
    );
  });
  it('makes touch-interactive labels and vector paths clickable in LVGL', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    label.interactions = [
      {
        id: 'tap',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'callback', name: 'on_label' }],
      },
    ];
    project.screens[0].elements.push({
      ...label,
      id: 'path-touch',
      name: 'Touch path',
      type: 'path',
      pathNodes: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
        { x: 20, y: 20, inX: 20, inY: 20, outX: 20, outY: 20, smooth: false },
      ],
    });
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('VISUALVGL_SET_CLICKABLE(touch_path, true)');
    expect(source).toContain('VISUALVGL_SET_CLICKABLE(welcome, true)');
    expect(source).toContain('visualvgl_invoke_callback("on_label")');
  });
  it('exports swipe interactions as LVGL gesture events', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'swipe',
        trigger: 'swipe',
        swipeDirection: 'left',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 55 }],
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('LV_EVENT_GESTURE');
    expect(source).toContain('LV_OBJ_FLAG_GESTURE_BUBBLE');
    expect(source).toContain('lv_indev_get_gesture_dir(indev) != LV_DIR_LEFT');
    expect(source).toContain('visualvgl_set_level(55.0)');
  });
  it('centers exported labels in their layer boxes with explicit clipping diagnostics', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements.find((item) => item.type === 'text')!;
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_text_align(welcome, LV_TEXT_ALIGN_CENTER');
    expect(source).toContain('lv_font_get_line_height');
    expect(result.warnings.join(' ')).toContain('clips to the layer width');
    expect(label.w).toBeGreaterThan(0);
  });
  it('exports primitive corner radii, borders, and button text styling', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      {
        ...base,
        id: 'shape',
        name: 'Shape',
        type: 'rect',
        fill: '#ff0080',
        stroke: '#123456',
        strokeWidth: 3,
        radius: 14,
      },
      {
        ...base,
        id: 'btn',
        name: 'Control',
        type: 'button',
        fill: '#22bb33',
        stroke: '#00000000',
        radius: 9,
        text: 'Go',
      },
    ];
    const result = generateLvgl(project),
      source = result.files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_radius(shape, 14, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_border_width(shape, 3, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_radius(control, 9, LV_PART_MAIN)');
    expect(source).toContain('lv_obj_set_style_text_color(control_label, lv_color_hex(0x101414)');
    expect(result.warnings.join(' ')).toContain('drawn inside its bounds');
  });
  it('exports switches as native LVGL switches with checked-state parts', () => {
    const project = structuredClone(starterProject);
    project.screens[0].elements.push({
      id: 'switch',
      name: 'Power switch',
      type: 'switch',
      x: 10,
      y: 10,
      w: 64,
      h: 32,
      rotation: 0,
      locked: false,
      scaleX: 1,
      scaleY: 1,
      strokeWidth: 1,
      fill: '#384048',
      onFill: '#8bd14a',
      knobFill: '#ffffff',
      activeKnobFill: '#102030',
      switchVariant: 'pill',
      stroke: '#00000000',
      opacity: 1,
      text: '',
      fontSize: 16,
      radius: 16,
      variable: 'enabled',
      visible: true,
    });
    project.variables.push({ name: 'enabled', type: 'boolean', value: true });
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_switch_create');
    expect(source).toContain('LV_PART_INDICATOR | LV_STATE_CHECKED');
    expect(source).toContain('LV_PART_KNOB | LV_STATE_CHECKED');
    expect(source).toContain('lv_obj_add_state(power_switch');
  });
});
