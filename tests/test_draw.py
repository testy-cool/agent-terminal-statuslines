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

    def test_a_wide_glyph_stays_in_its_cell(self):
        img = draw.draw(' \n', 2)
        left = draw.PAD * draw.SCALE + draw.CW
        spill = {img.getpixel((x, y)) for x in range(left, left + draw.CW) for y in range(img.height)}
        self.assertEqual(spill, {draw.BG})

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
