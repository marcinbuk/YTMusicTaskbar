# -*- coding: utf-8 -*-
"""Pure rectangle maths for the PiP window. A rectangle is a tuple
(left, top, right, bottom) in screen pixels. No Kodi or Windows imports,
so this module can be tested anywhere."""


def width(rect):
    return rect[2] - rect[0]


def height(rect):
    return rect[3] - rect[1]


def contains(rect, point):
    return rect[0] <= point[0] < rect[2] and rect[1] <= point[1] < rect[3]


def make_rect(x, y, w, h):
    x, y, w, h = int(round(x)), int(round(y)), int(round(w)), int(round(h))
    return (x, y, x + w, y + h)


def offset(rect, dx, dy):
    return (rect[0] + dx, rect[1] + dy, rect[2] + dx, rect[3] + dy)


def limits(work, scale):
    """(min width, max width, max height) for a PiP window on this work area."""
    min_w = 200 * scale
    max_w = 0.9 * width(work)
    max_h = 0.9 * height(work)
    return min_w, max_w, max_h


def fit(w, aspect, min_w, max_w, max_h):
    """Width and height for a window of the given aspect ratio, kept within limits."""
    w = max(min_w, min(w, max_w))
    h = w / aspect
    if h > max_h:
        h = max_h
        w = h * aspect
    return int(round(w)), int(round(h))


def initial_size(work, aspect, width_fraction, scale):
    min_w, max_w, max_h = limits(work, scale)
    # very tall videos (phone clips) would get huge, so cap the height at 60%
    return fit(width(work) * width_fraction, aspect, min_w, max_w,
               min(max_h, 0.6 * height(work)))


def corner_rect(work, corner, w, h, margin):
    """Rectangle of size w x h in a corner ('br', 'bl', 'tr', 'tl') of the work area."""
    wl, wt, wr, wb = work
    x = wl + margin if corner[1] == 'l' else wr - margin - w
    y = wt + margin if corner[0] == 't' else wb - margin - h
    return make_rect(x, y, w, h)


def clamp_into(rect, work):
    """Moves the rectangle so that it lies inside the work area (keeps its size)."""
    wl, wt, wr, wb = work
    w, h = width(rect), height(rect)
    x = min(max(rect[0], wl), wr - w)
    y = min(max(rect[1], wt), wb - h)
    x = max(x, wl)  # if the window is bigger than the area, align to the top-left
    y = max(y, wt)
    return (x, y, x + w, y + h)


def snap(rect, work, margin, distance):
    """Sticks the window to the screen edges (at the margin) when it is dropped
    close to them, then keeps it fully on screen."""
    wl, wt, wr, wb = work
    w, h = width(rect), height(rect)
    x, y = rect[0], rect[1]
    if x - (wl + margin) <= distance:
        x = wl + margin
    elif (wr - margin) - (x + w) <= distance:
        x = wr - margin - w
    if y - (wt + margin) <= distance:
        y = wt + margin
    elif (wb - margin) - (y + h) <= distance:
        y = wb - margin - h
    return clamp_into((x, y, x + w, y + h), work)


def fraction(rect, point):
    """Position of the point inside the rectangle, 0..1 on each axis."""
    return ((point[0] - rect[0]) / float(width(rect)),
            (point[1] - rect[1]) / float(height(rect)))


def hit_zone(rect, point, edge, controls=None):
    """What is under the mouse: None (outside), the id of a button (controls:
    id -> (x0, y0, x1, y1) as fractions of the window), 'body' (drag to move)
    or an edge/corner for resizing: 't', 'b', 'l', 'r', 'tl', 'tr', 'bl', 'br'."""
    if not contains(rect, point):
        return None
    l, t, r, b = rect
    x, y = point
    fx, fy = fraction(rect, point)
    for control_id, (x0, y0, x1, y1) in (controls or {}).items():
        if x0 <= fx <= x1 and y0 <= fy <= y1:
            return control_id
    near_l, near_r = x - l < edge, r - 1 - x < edge
    near_t, near_b = y - t < edge, b - 1 - y < edge
    if not (near_l or near_r or near_t or near_b):
        return 'body'
    corner = 2 * edge
    in_l, in_r = x - l < corner, r - 1 - x < corner
    in_t, in_b = y - t < corner, b - 1 - y < corner
    zone = ''
    if near_t or (in_t and (near_l or near_r)):
        zone += 't'
    elif near_b or (in_b and (near_l or near_r)):
        zone += 'b'
    if near_l or (in_l and (near_t or near_b)):
        zone += 'l'
    elif near_r or (in_r and (near_t or near_b)):
        zone += 'r'
    return zone


def resize(start, zone, dx, dy, aspect, min_w, max_w, max_h, bounds=None):
    """New rectangle while dragging an edge or corner by (dx, dy), keeping the
    aspect ratio. The opposite edge/corner stays where it was. With bounds
    (the work area) the window stops growing at the screen edge instead of
    being pushed back later."""
    l, t, r, b = start
    w0, h0 = float(width(start)), float(height(start))
    if bounds is not None:
        bl, bt, br, bb = bounds
        cx, cy = (l + r) / 2.0, (t + b) / 2.0
        if 'l' in zone:
            room_w = r - bl
        elif 'r' in zone:
            room_w = br - l
        else:
            room_w = 2 * min(cx - bl, br - cx)
        if 't' in zone:
            room_h = b - bt
        elif 'b' in zone:
            room_h = bb - t
        else:
            room_h = 2 * min(cy - bt, bb - cy)
        max_w = max(min_w, min(max_w, room_w))
        max_h = max(min_w / aspect, min(max_h, room_h))
    candidates = []
    if 'l' in zone:
        candidates.append(w0 - dx)
    if 'r' in zone:
        candidates.append(w0 + dx)
    if 't' in zone:
        candidates.append((h0 - dy) * aspect)
    if 'b' in zone:
        candidates.append((h0 + dy) * aspect)
    if not candidates:
        return start
    # on a corner follow whichever direction the mouse moved further
    new_w = max(candidates, key=lambda c: abs(c - w0))
    w, h = fit(new_w, aspect, min_w, max_w, max_h)
    if 'l' in zone:
        x = r - w
    elif 'r' in zone:
        x = l
    else:
        x = l + (w0 - w) / 2.0
    if 't' in zone:
        y = b - h
    elif 'b' in zone:
        y = t
    else:
        y = t + (h0 - h) / 2.0
    x, y = int(round(x)), int(round(y))
    return (x, y, x + w, y + h)


def anchor_info(rect, work):
    """Remembers where the window sits: the nearest corner and its distance
    from that corner, as fractions of the work area (works on any screen)."""
    wl, wt, wr, wb = work
    ww, wh = float(width(work)), float(height(work))
    cx, cy = (rect[0] + rect[2]) / 2.0, (rect[1] + rect[3]) / 2.0
    horizontal = 'l' if cx < (wl + wr) / 2.0 else 'r'
    vertical = 't' if cy < (wt + wb) / 2.0 else 'b'
    dx = rect[0] - wl if horizontal == 'l' else wr - rect[2]
    dy = rect[1] - wt if vertical == 't' else wb - rect[3]
    return {'corner': vertical + horizontal, 'dx': dx / ww, 'dy': dy / wh,
            'wfrac': width(rect) / ww}


def rect_from_anchor(work, info, w, h):
    wl, wt, wr, wb = work
    ww, wh = width(work), height(work)
    corner = info.get('corner', 'br')
    dx, dy = info.get('dx', 0.0) * ww, info.get('dy', 0.0) * wh
    x = wl + dx if corner[1] == 'l' else wr - dx - w
    y = wt + dy if corner[0] == 't' else wb - dy - h
    return clamp_into(make_rect(x, y, w, h), work)
