"""Render Polwave's original mark and small UI icons."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path("src/ui/assets")
OUT.mkdir(parents=True, exist_ok=True)
BUILD = Path("build")
BUILD.mkdir(exist_ok=True)
N = 96

def icon(name, lines=(), circles=(), rects=(), arcs=()):
    img = Image.new("RGBA", (N, N))
    draw = ImageDraw.Draw(img)
    width = 8
    for line in lines:
        xy = [(int(x * 4), int(y * 4)) for x, y in line]
        draw.line(xy, fill="#D5C7FF", width=width, joint="curve")
        for x, y in xy:
            draw.ellipse((x - 3.5, y - 3.5, x + 3.5, y + 3.5), fill="#D5C7FF")
    for x, y, r, filled in circles:
        box = ((x-r)*4,(y-r)*4,(x+r)*4,(y+r)*4)
        draw.ellipse(box, fill="#D5C7FF" if filled else None, outline="#D5C7FF", width=width)
    for left, top, right, bottom, radius in rects:
        draw.rounded_rectangle((left*4,top*4,right*4,bottom*4), radius*4, outline="#D5C7FF", width=width)
    for x0,y0,x1,y1,start,end in arcs:
        draw.arc((x0*4,y0*4,x1*4,y1*4), start=start, end=end, fill="#D5C7FF", width=width)
    img.save(OUT / (name + ".png"))

icon("route", lines=[[(5,17),(5,13),(9,9),(15,9),(19,5)]], circles=[(5,19,2,False),(19,5,2,False)])
icon("pulse", lines=[[(2,12),(6,12),(9,5),(13,19),(16,12),(22,12)]])
icon("heart", lines=[[(12,20),(4,12),(3,9),(5,5),(9,5),(12,8),(15,5),(19,5),(21,9),(20,12),(12,20)]])
icon("gear", lines=[[(10,3),(14,3),(15,6),(18,6),(21,10),(19,12),(21,14),(18,18),(15,18),(14,21),(10,21),(9,18),(6,18),(3,14),(5,12),(3,10),(6,6),(9,6),(10,3)]], circles=[(12,12,3,False)])
icon("lock", rects=[(5,10,19,21,2.5)], arcs=[(8,3,16,14,180,359)], circles=[(12,15,0.65,True)])
icon("globe", circles=[(12,12,9,False)], arcs=[(8,3,16,21,0,360)], lines=[[(3,12),(21,12)]])
icon("wifi", circles=[(12,18,0.8,True)], arcs=[(7,14,17,23,220,320),(3,10,21,28,218,322),(-1,5,25,31,220,320)])
icon("shield", lines=[[(12,3),(20,6),(20,12),(18,16),(12,21),(6,16),(4,12),(4,6),(12,3)],[(9,12),(11,14),(15,10)]])
icon("screen", rects=[(3,4,21,16,2)], lines=[[(12,16),(12,20)],[(8,20),(16,20)]])
icon("game", lines=[[(8,7),(5,8),(3,12),(2,17),(5,19),(9,15),(15,15),(19,19),(22,17),(21,12),(19,8),(16,7),(8,7)],[(6,11),(10,11)],[(8,9),(8,13)]], circles=[(16,12,0.8,True),(19,10,0.8,True)])
icon("check", circles=[(12,12,9,False)], lines=[[(8,12),(11,15),(16,9)]])
icon("info", circles=[(12,12,9,False),(12,8,0.75,True)], lines=[[(12,11),(12,16)]])
icon("plus", lines=[[(12,5),(12,19)],[(5,12),(19,12)]])
icon("stop", rects=[(6,6,18,18,2)])
icon("copy", rects=[(8,8,20,21,2)], lines=[[(16,4),(5,4),(4,5),(4,16)]])
icon("close", lines=[[(6,6),(18,18)],[(18,6),(6,18)]])
icon("refresh", arcs=[(4,4,20,20,20,323)], lines=[[(20,4),(20,10),(14,10)]])

size = 1024
mark = Image.new("RGBA", (size,size))
mask = Image.new("L", (size,size))
ImageDraw.Draw(mask).rounded_rectangle((48,48,976,976), radius=236, fill=255)
for y in range(size):
    for x in range(size):
        f = (x + y) / (size * 2)
        mark.putpixel((x,y), (int(189-93*f), int(161-83*f), int(255-19*f), 255))
mark.putalpha(mask)
draw = ImageDraw.Draw(mark)
draw.rounded_rectangle((56,56,968,968), radius=228, outline="#C5AFFF", width=8)
for points in [[(251,624),(394,480),(520,542),(706,355)],[(313,698),(436,581),(560,641),(766,435)]]:
    draw.line(points, fill="#191434", width=63, joint="curve")
    for x,y in points:
        draw.ellipse((x-30,y-30,x+30,y+30), fill="#191434")
draw.ellipse((666,313,745,392), fill="#FFF1FF")
mark.save(BUILD / "icon.png")
mark.resize((120,120), Image.Resampling.LANCZOS).save(OUT / "mark.png")
mark.save(BUILD / "icon.icns")
mark.save(BUILD / "icon.ico", sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
