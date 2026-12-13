/* RNR BIGBIKES RENTAL — fleet data
   rates: array of daily rate tiers by km allowance. Empty array = "Price on inquiry".
   Specs are typical published manufacturer figures and may vary by model year/trim.
   Replace `photo:null` with "assets/bikes/<file>.jpg" once you add your own photos. */

const BIKES = [
  {
    id:"z1000", brand:"Kawasaki", name:"Z1000", ccNum:1043, ccLabel:"1043cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/z1000.jpg",
    displacement:"1,043 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 142 hp @ 10,000 rpm", torque:"≈ 111 Nm @ 7,300 rpm",
    transmission:"6-speed manual", seat:"815 mm", weight:"≈ 221 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"4,499"},{label:"250 km / day", price:"5,499"}],
    blurb:"Kawasaki's aggressive Sugomi-styled liter-class streetfighter — raw inline-four punch with a menacing stance."
  },
  {
    id:"zx6r", brand:"Kawasaki", name:"Ninja ZX-6R", ccNum:636, ccLabel:"636cc",
    type:"Sport", klass:"600-700cc", photo:"assets/bikes/zx6r.jpg",
    displacement:"636 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 130 hp @ 13,000 rpm", torque:"≈ 70 Nm @ 11,000 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"830 mm", weight:"≈ 196 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"4,499"},{label:"250 km / day", price:"5,499"}],
    blurb:"Track-bred 636 supersport with class-leading midrange — equally at home on the canyon and the circuit."
  },
  {
    id:"zx4rr", brand:"Kawasaki", name:"Ninja ZX-4RR", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/zx4rr.jpg",
    displacement:"399 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 77 hp @ 14,500 rpm (80 hp w/ Ram Air)", torque:"≈ 39 Nm @ 13,000 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"800 mm", weight:"≈ 189 kg (wet)", fuel:"15 L",
    rates:[{label:"150 km / day", price:"3,899"},{label:"250 km / day", price:"4,899"}],
    blurb:"A rare breed — a screaming 399cc inline-FOUR that revs to ~16,000 rpm. Supersport thrills in a lightweight 400 package."
  },
  {
    id:"z650", brand:"Kawasaki", name:"Z650", ccNum:649, ccLabel:"649cc",
    type:"Naked", klass:"600-700cc", photo:"assets/bikes/z650.jpg",
    displacement:"649 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 68 hp @ 8,000 rpm", torque:"≈ 64 Nm @ 6,700 rpm",
    transmission:"6-speed manual", seat:"790 mm", weight:"≈ 187 kg (wet)", fuel:"15 L",
    rates:[{label:"Unlimited km", price:"2,999"}],
    blurb:"Light, flickable middleweight naked — friendly low seat and torquey twin make it a favorite all-rounder."
  },
  {
    id:"ninja400-krt", brand:"Kawasaki", name:"Ninja 400 (Black/Green KRT)", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/ninja400-krt.jpg",
    displacement:"399 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 10,000 rpm", torque:"≈ 38 Nm @ 8,000 rpm",
    transmission:"6-speed manual", seat:"785 mm", weight:"≈ 168 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,499"},{label:"250 km / day", price:"3,500"}],
    blurb:"Full-fairing entry sport in black & green Kawasaki Racing Team livery — easy to ride, genuinely quick, beginner-friendly."
  },
  {
    id:"ninja400-gold", brand:"Kawasaki", name:"Ninja 400 (Black/Gold)", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/ninja400-gold.jpg",
    displacement:"399 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 10,000 rpm", torque:"≈ 38 Nm @ 8,000 rpm",
    transmission:"6-speed manual", seat:"785 mm", weight:"≈ 168 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,499"},{label:"250 km / day", price:"3,500"}],
    blurb:"The approachable Ninja 400 in a sharp black & gold scheme — sporty looks with easy, confidence-building manners."
  },
  {
    id:"eliminator450", brand:"Kawasaki", name:"Eliminator 450", ccNum:451, ccLabel:"451cc",
    type:"Cruiser", klass:"400-500cc", photo:"assets/bikes/eliminator450.jpg",
    displacement:"451 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 9,000 rpm", torque:"≈ 43 Nm @ 6,000 rpm",
    transmission:"6-speed manual, assist & slipper clutch", seat:"735 mm", weight:"≈ 176 kg (wet)", fuel:"12.9 L",
    rates:[{label:"Unlimited km", price:"3,999"}],
    blurb:"Light, low sport-cruiser with a Ninja-derived twin — super-low 735mm seat and easy handling make it a joy to ride."
  },
  {
    id:"versys1000", brand:"Kawasaki", name:"Versys 1000 SE", ccNum:1043, ccLabel:"1043cc",
    type:"Adventure", klass:"1000cc+", photo:"assets/bikes/versys1000.jpg",
    displacement:"1,043 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 118 hp @ 9,000 rpm", torque:"≈ 102 Nm @ 7,500 rpm",
    transmission:"6-speed manual", seat:"840 mm", weight:"≈ 257 kg (wet)", fuel:"21 L",
    rates:[{label:"Unlimited km", price:"4,499"}],
    blurb:"Comfortable liter-class adventure-tourer — smooth inline-four power and long-haul ergonomics for big rides."
  },
  {
    id:"cbr650r", brand:"Honda", name:"CBR650R", ccNum:649, ccLabel:"649cc",
    type:"Sport", klass:"600-700cc", photo:"assets/bikes/cbr650r.jpg",
    displacement:"649 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 94 hp @ 12,000 rpm", torque:"≈ 63 Nm @ 9,500 rpm",
    transmission:"6-speed manual", seat:"810 mm", weight:"≈ 208 kg (wet)", fuel:"15.4 L",
    rates:[{label:"150 km / day", price:"4,499"},{label:"250 km / day", price:"5,499"}],
    blurb:"Screaming inline-four with sportbike looks and road-friendly comfort — that signature four-cylinder howl."
  },
  {
    id:"cb400", brand:"Honda", name:"CB400 Super Four (Revo)", ccNum:399, ccLabel:"399cc",
    type:"Naked", klass:"400-500cc", photo:"assets/bikes/cb400.jpg",
    displacement:"399 cc", engine:"Liquid-cooled inline-4, DOHC w/ HYPER VTEC",
    power:"≈ 56 hp @ 11,000 rpm", torque:"≈ 39 Nm @ 9,500 rpm",
    transmission:"6-speed manual", seat:"755 mm", weight:"≈ 199 kg (wet)", fuel:"18 L",
    rates:[{label:"150 km / day", price:"2,999"},{label:"250 km / day", price:"3,500"}],
    blurb:"The legendary VTEC inline-four naked — buttery smooth, iconic exhaust note, beloved by Filipino riders for decades."
  },
  {
    id:"cb1300", brand:"Honda", name:"CB1300 Super Four", ccNum:1284, ccLabel:"1284cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/cb1300.jpg",
    displacement:"1,284 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 113 hp @ 7,750 rpm", torque:"≈ 117 Nm @ 6,250 rpm",
    transmission:"5-speed manual", seat:"780 mm", weight:"≈ 267 kg (wet)", fuel:"21 L",
    rates:[],
    blurb:"Big-bore muscle roadster — effortless torque and a planted, premium feel from one of Honda's biggest nakeds."
  },
  {
    id:"venturi500", brand:"Bristol", name:"Venturi 500", ccNum:471, ccLabel:"471cc",
    type:"Adventure", klass:"400-500cc", photo:"assets/bikes/venturi500.jpg",
    displacement:"471 cc", engine:"Liquid-cooled parallel-twin, DOHC",
    power:"≈ 47 hp @ 8,500 rpm", torque:"≈ 43 Nm @ 6,500 rpm",
    transmission:"6-speed manual", seat:"820 mm", weight:"178 kg (kerb)", fuel:"21 L",
    rates:[{label:"150 km / day", price:"2,999"},{label:"250 km / day", price:"3,500"}],
    blurb:"Philippine-assembled middleweight adventure tourer — KYB inverted forks, ABS, and a 21L tank for real distance."
  },
  {
    id:"trk502x", brand:"Benelli", name:"TRK 502X", ccNum:500, ccLabel:"500cc",
    type:"Adventure", klass:"400-500cc", photo:"assets/bikes/trk502x.jpg",
    displacement:"499.6 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 47 hp @ 8,500 rpm", torque:"≈ 46 Nm @ 6,000 rpm",
    transmission:"6-speed manual", seat:"≈ 840 mm", weight:"≈ 235 kg (wet)", fuel:"20 L",
    rates:[{label:"Unlimited km", price:"3,499"}],
    blurb:"Adventure-biased TRK with a 19-inch front wheel and taller stance — built for light trails and long-distance touring."
  },
  {
    id:"450srs", brand:"CFMoto", name:"450SR-S", ccNum:449, ccLabel:"449cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/450srs.jpg",
    displacement:"449 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 46–50 hp @ 9,250–9,500 rpm", torque:"≈ 40 Nm @ 7,750 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"795 mm", weight:"≈ 179 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,999"},{label:"250 km / day", price:"3,500"}],
    blurb:"Exotic-looking lightweight sport — winglets, USD forks, radial brakes and a curved TFT, well above its class."
  },
  {
    id:"r1250gs", brand:"BMW", name:"R1250GS Triple Black", ccNum:1254, ccLabel:"1254cc",
    type:"Adventure", klass:"1000cc+", photo:"assets/bikes/r1250gs.jpg",
    displacement:"1,254 cc", engine:"Boxer-twin w/ ShiftCam, DOHC",
    power:"≈ 136 hp @ 7,750 rpm", torque:"≈ 143 Nm @ 6,250 rpm",
    transmission:"6-speed manual", seat:"850 mm", weight:"≈ 249 kg (wet)", fuel:"20 L",
    rates:[{label:"150 km / day", price:"7,999"},{label:"250 km / day", price:"8,999"}],
    blurb:"The ultimate adventure machine in stealthy Triple Black — ShiftCam boxer power, electronic suspension, and the full GS legend underneath you."
  },
  {
    id:"rninet", brand:"BMW", name:"R nineT (R9T 1200)", ccNum:1170, ccLabel:"1170cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/rninet.jpg",
    displacement:"1,170 cc", engine:"Air/oil-cooled boxer-twin, DOHC",
    power:"≈ 109 hp @ 7,250 rpm", torque:"≈ 116 Nm @ 6,000 rpm",
    transmission:"6-speed manual", seat:"805 mm", weight:"≈ 222 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"5,999"},{label:"250 km / day", price:"6,999"}],
    blurb:"Heritage boxer roadster — premium machined details and that unmistakable BMW air-cooled character."
  },
  {
    id:"burgman400", brand:"Suzuki", name:"Burgman 400", ccNum:400, ccLabel:"400cc",
    type:"Scooter", klass:"400-500cc", photo:"assets/bikes/burgman400.jpg",
    displacement:"400 cc", engine:"Liquid-cooled single-cylinder, DOHC",
    power:"≈ 31 hp @ 6,300 rpm", torque:"≈ 38 Nm @ 4,800 rpm",
    transmission:"CVT automatic (twist-and-go)", seat:"755 mm", weight:"≈ 218 kg (wet)", fuel:"13.5 L",
    rates:[{label:"150 km / day", price:"2,999"},{label:"250 km / day", price:"3,500"}],
    blurb:"Big-bike comfort with no clutch — a smooth, spacious maxi-scooter perfect for relaxed touring and city miles."
  },
];

if (typeof module !== "undefined") { module.exports = BIKES; }
