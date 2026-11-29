import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import draw


def column(img, x, row):
    """Pixels of one terminal row at one x, as a set of colours."""
    top = draw.PAD * draw.SCALE + row * draw.CH
    return {img.getpixel((x, y)) for y in range(top, top + draw.CH)}


class Draw(unittest.TestCase):
    def test_borders_line_up_beside_fallback_glyphs(self):
        img = draw.draw('│⣿▰▱│\n│abcd│\n', 6)
        for col in (0, 5):
            x = draw.PAD * draw.SCALE + col * draw.CW + draw.CW // 2
            for row in (0, 1):
                self.assertEqual(column(img, x, row), {draw.FG}, (col, row))

    def test_a_wide_glyph_is_scaled_into_its_cell(self):
        l, t, r, b = draw.LOADED[0].getbbox('◈', anchor='ls')
        self.assertGreater(r - l, draw.CW)  # otherwise this test proves nothing
        free = draw.glyph('◈', draw.FG, 3 * draw.CW, False).getbbox()
        tight = draw.glyph('◈', draw.FG, draw.CW, False).getbbox()
        self.assertLess(tight[3] - tight[1], free[3] - free[1])  # drawn smaller, not cut off

    def test_text_takes_its_colour(self):
        img = draw.draw('\x1b[38;2;250;0;0mM\x1b[0m\n', 1)
        self.assertIn((250, 0, 0), {c for _, c in img.getcolors(100000)})

    def test_corners_join_their_lines(self):
        img = draw.draw('╭─╮\n│ │\n╰─╯\n', 3)
        o, mid = draw.PAD * draw.SCALE, draw.CH // 2
        for row in (0, 2):
            for x in range(o + draw.CW, o + 2 * draw.CW):
                self.assertEqual(img.getpixel((x, o + row * draw.CH + mid)), draw.FG)
        for col in (0, 2):
            x = o + col * draw.CW + draw.CW // 2
            for y in range(o + mid + draw.CW, o + 2 * draw.CH + mid - draw.CW):
                self.assertEqual(img.getpixel((x, y)), draw.FG)

    def test_filled_blocks_meet(self):
        img = draw.draw('██\n', 2)
        o = draw.PAD * draw.SCALE
        self.assertEqual({img.getpixel((x, o + draw.CH // 2)) for x in range(o, o + 2 * draw.CW)}, {draw.FG})

    def test_text_is_12px_at_the_width_a_card_shows(self):
        img = draw.draw(' ' * 80 + '\n', 80)
        self.assertGreaterEqual(draw.SIZE * draw.CARD_WIDTH / img.width, 12)
        self.assertGreaterEqual(draw.SIZE, 28)  # sharp at twice the shown size

    def test_a_two_column_glyph_takes_two_cells(self):
        img = draw.draw('⚡│\n', 3)
        x = draw.PAD * draw.SCALE + 2 * draw.CW + draw.CW // 2
        self.assertEqual(column(img, x, 0), {draw.FG})

    def test_a_glyph_no_font_has_stops_the_run(self):
        with self.assertRaises(SystemExit):
            draw.draw('\U0001F43E\n', 2)

    def test_background_colour_is_drawn(self):
        img = draw.draw('\x1b[48;2;200;10;10m  \x1b[0m\n', 2)
        self.assertIn((200, 10, 10), column(img, draw.PAD * draw.SCALE + 4, 0))


if __name__ == '__main__':
    unittest.main()
