"""NCERT Physics + Chemistry concept map (Class 11 + 12), the counterpart of ncert_bio_concepts.py.

Each chapter: (id, subject, class, chapter_no, name, in_current_syllabus, [concepts])
Each concept: (slug, name, keyword regex, NCERT section numbers it covers)
  - keywords drive the first-pass tagger only (tag_pc.py); every tag is then checked (pc_tag_reviews.json)
  - section numbers are top-level sections of the rationalised books (2026-27 reprint, ncert_sections_pc.py);
    a concept without sections has no NCERT text in the current books

Chapter numbers follow the rationalised books; part 2 of a book continues part 1 (Physics 11 ch 8 = keph201).
Chapters that are not in the current books use ids '<subj><class>-xNN' and numbers after the last current chapter:
  - in_current_syllabus False: removed from both the books and the NMC NEET UG 2026 syllabus (old PYQs keep a tag,
    forecasts leave them out)
  - in_current_syllabus True: in the NEET 2026 syllabus but not in the current NCERT books (p-Block elements,
    practical chemistry) — questions are tagged and counted, but there are no NCERT lines to link
"""

CHAPTERS = [
    # ───────────── Physics, Class 11 ─────────────
    ('phy11-ch01', 'physics', 11, 1, 'Units and Measurement', True, [
        ('si-units', 'SI units, fundamental and derived units, measurement of length, mass, time', r'\bSI\b|unit of|units? (is|are|of)|fundamental units?|derived units?|light[- ]year|parsec|astronomical unit|fermi|angstrom|parallax|CGS|MKS', ['1.1', '1.2']),
        ('errors-significant-figures', 'Significant figures, accuracy, precision, errors, least count (vernier, screw gauge)', r'significant (figure|digit)|accura|precision|\berror|least count|vernier|screw gauge|zero error|rounding|uncertaint', ['1.3']),
        ('dimensions', 'Dimensions, dimensional formulae and dimensional analysis', r'dimension|\[M|ML|homogeneity', ['1.4', '1.5', '1.6']),
    ]),
    ('phy11-ch02', 'physics', 11, 2, 'Motion in a Straight Line', True, [
        ('displacement-velocity', 'Position, displacement, speed, average and instantaneous velocity', r'average (speed|velocity)|instantaneous|displacement|distance travelled|uniform (motion|velocity)|position[- ]time|x ?- ?t graph', ['2.1', '2.2']),
        ('acceleration-graphs', 'Acceleration; velocity-time graphs', r'acceleration|velocity[- ]time|v ?- ?t graph|retardat|decelerat', ['2.3']),
        ('kinematic-equations', 'Equations of uniformly accelerated motion; free fall, motion under gravity', r'uniformly accelerated|equations? of motion|dropped|thrown (vertically|upward|up)|free(ly)? fall|falls? freely|height of|from the top of|tower|maximum height|stone is (thrown|dropped)|released from rest|starts from rest|nth second', ['2.4']),
        ('relative-velocity-1d', 'Relative velocity in one dimension', r'relative (velocity|speed)|with respect to the (other|train|car)|overtak|two trains|two cars', []),  # removed from the rationalised book (no NCERT text)
    ]),
    ('phy11-ch03', 'physics', 11, 3, 'Motion in a Plane', True, [
        ('vectors', 'Scalars and vectors; addition, resolution, unit vectors, scalar and vector products', r'vector|scalar|resultant|unit vector|\bî|\bĵ|i ?\^|dot product|cross product|resolution|parallelogram law|triangle law|magnitude of (the )?(sum|resultant)', ['3.2', '3.3', '3.4', '3.5', '3.6']),
        ('motion-in-plane', 'Motion in a plane with constant acceleration; relative velocity in 2D, rain-umbrella, river-boat', r'motion in a plane|river|boat|swimmer|rain|umbrella|flowing|current of the river|position vector|r ?= ?\(?\d*t', ['3.7', '3.8']),
        ('projectile-motion', 'Projectile motion: range, maximum height, time of flight, trajectory', r'projectile|projected|range|time of flight|trajectory|angle of projection|horizontal(ly)? (thrown|projected|with)|thrown horizontally|at an angle .{0,20}horizontal|parabol', ['3.9']),
        ('uniform-circular-motion', 'Uniform circular motion: angular velocity, centripetal acceleration', r'circular (motion|path)|centripetal acceleration|angular (velocity|speed|frequency)|revolutions per|rpm|uniform circular|radial acceleration|tangential acceleration', ['3.10']),
    ]),
    ('phy11-ch04', 'physics', 11, 4, 'Laws of Motion', True, [
        ('newtons-laws', "Inertia; Newton's first, second and third laws; force", r"inertia|newton'?s (first|second|third)|first law|second law of motion|third law|action and reaction|force (acting|applied|exerted)|net force|apparent weight|lift|elevator", ['4.2', '4.3', '4.4', '4.5', '4.6']),
        ('momentum-impulse', 'Linear momentum, impulse, conservation of momentum (gun recoil, rockets)', r'momentum|impulse|recoil|gun|bullet|rocket|explod|breaks? into|split into', ['4.7']),
        ('equilibrium-connected-bodies', 'Equilibrium of a particle, free-body diagrams, connected bodies, pulleys, strings', r'equilibrium of a particle|free[- ]body|pulley|string|tension|connected|atwood|blocks? (of mass|m)|massless|inextensible|rope', ['4.8', '4.11']),
        ('friction', 'Static and kinetic friction, rolling friction, motion on inclined planes', r'friction|inclined plane|incline|angle of repose|rough (surface|plane|horizontal)|coefficient of (static|kinetic|sliding)', ['4.9']),
        ('circular-motion-dynamics', 'Dynamics of circular motion: banking of roads, vehicle on a curve', r'bank|curve(d)? (road|path|track)|turn(ing)?.{0,20}(car|cyclist|road)|conical pendulum|centripetal force|death well|vertical circle', ['4.10']),
    ]),
    ('phy11-ch05', 'physics', 11, 5, 'Work, Energy and Power', True, [
        ('work-kinetic-energy', 'Work by constant and variable force, kinetic energy, work-energy theorem', r'work done|work-energy|work energy theorem|kinetic energy|variable force|force-displacement|F ?= ?\(?\d*x', ['5.2', '5.3', '5.4', '5.5', '5.6']),
        ('potential-energy-conservation', 'Potential energy, conservative forces, conservation of mechanical energy, spring PE', r'potential energy|conservative force|mechanical energy|spring constant|compress(ed|ion) of (the )?spring|elongat.{0,20}spring|spring (of|is)|conservation of energy|non-?conservative', ['5.7', '5.8', '5.9']),
        ('power', 'Power', r'\bpower\b|horse ?power|\bhp\b|\bwatt|pump|motor|engine.{0,20}(lift|raise)|lifts? water', ['5.10']),
        ('collisions', 'Elastic and inelastic collisions; coefficient of restitution', r'collision|collide|elastic|inelastic|coefficient of restitution|head[- ]on|strikes? (a|another)|sticks? to|bounce', ['5.11']),
    ]),
    ('phy11-ch06', 'physics', 11, 6, 'System of Particles and Rotational Motion', True, [
        ('centre-of-mass', 'Centre of mass and its motion; momentum of a system', r'centre of mass|center of mass|\bc\.?m\.?\b|centre of gravity', ['6.2', '6.3', '6.4']),
        ('torque-angular-momentum', 'Vector product, angular velocity, torque and angular momentum of a particle', r'torque|moment of (a )?force|angular momentum|couple|r ?× ?F|cross product', ['6.5', '6.6', '6.7']),
        ('rigid-body-equilibrium', 'Equilibrium of a rigid body; principle of moments, centre of gravity', r'equilibrium of a rigid|principle of moments|rigid body|lever|see-?saw|ladder|rod .{0,40}(pivot|hinge|support)', ['6.8']),
        ('moment-of-inertia', 'Moment of inertia; radius of gyration; parallel and perpendicular axes', r'moment of inertia|radius of gyration|parallel axes|perpendicular axes|axis (passing|through)|about (an|its) axis|\bdisc\b|ring|solid sphere|hollow sphere|cylinder', ['6.9']),
        ('rotational-dynamics', 'Kinematics and dynamics of rotation; rotational KE, work, power; rolling', r'angular acceleration|rotational (kinetic|motion|energy)|rolling|rolls? (down|without)|fly ?wheel|wheel|rotat(es|ing) (about|with)|revolution', ['6.10', '6.11']),
        ('conservation-angular-momentum', 'Conservation of angular momentum', r'conservation of angular momentum|angular momentum (is )?conserved|ice skater|skater|ballet|folds? (her|his) arms|stretch(es)? (her|his) arms', ['6.12']),
    ]),
    ('phy11-ch07', 'physics', 11, 7, 'Gravitation', True, [
        ('kepler-laws', "Kepler's laws of planetary motion", r"kepler|areal velocity|planet.{0,40}(orbit|ellip|sun)|perihelion|aphelion|time period.{0,20}planet", ['7.1', '7.2']),
        ('universal-law', 'Universal law of gravitation; gravitational constant; shell theorem', r'universal (law of )?gravitation|gravitational (force|constant|attraction|field)|\bG\b ?=|newton.{0,10}law of gravitation|two (point )?masses|mass of the (earth|sun|planet)|cavendish', ['7.3', '7.4']),
        ('variation-of-g', 'Acceleration due to gravity; its variation with altitude and depth', r'acceleration due to gravity|value of g|\bg\b (at|on|decreases|increases)|height (above|from) the (earth|surface)|depth|below the surface|weight .{0,30}(planet|moon|height)|altitude', ['7.5', '7.6']),
        ('gravitational-potential', 'Gravitational potential energy and potential', r'gravitational potential|potential energy of (a|the) (body|mass|satellite|system)|binding energy of (a )?satellite', ['7.6', '7.7']),  # 7.7 heading is not in the PDF text layer: its text sits at the end of 7.6
        ('escape-speed', 'Escape speed', r'escape (speed|velocity)', ['7.8']),
        ('satellites', 'Earth satellites, orbital speed, period, energy, geostationary satellites', r'satellite|orbital (speed|velocity)|geostationary|polar satellite|revolv(es|ing) (around|round) the earth|orbit(ing)? (around|round)|weightless', ['7.9', '7.10']),
    ]),
    ('phy11-ch08', 'physics', 11, 8, 'Mechanical Properties of Solids', True, [
        ('stress-strain', "Elasticity, stress, strain, Hooke's law, stress-strain curve", r"stress|strain|hooke|elastic limit|yield point|breaking|ductile|brittle|elastomer|elasticity|plasticity", ['8.1', '8.2', '8.3', '8.4']),
        ('elastic-moduli', "Young's, bulk and shear modulus; Poisson's ratio; elastic potential energy", r"young'?s modulus|bulk modulus|shear modulus|modulus of rigidity|compressibility|poisson|elongation|extension of (a|the) wire|wire.{0,40}(stretch|length|load)|elastic (potential )?energy|stretched wire", ['8.5', '8.6']),
    ]),
    ('phy11-ch09', 'physics', 11, 9, 'Mechanical Properties of Fluids', True, [
        ('pressure', "Pressure, Pascal's law, hydraulic machines, buoyancy", r"pressure|pascal|hydraulic|buoyan|archimedes|float|immersed|submerged|density of (the )?liquid|gauge pressure|atmospheric pressure|barometer|manometer|U-tube", ['9.1', '9.2']),
        ('fluid-flow', "Streamline flow, equation of continuity, Bernoulli's principle, Torricelli", r"bernoulli|streamline|continuity|torricelli|efflux|venturi|flow rate|rate of flow|pipe|aerofoil|lift on|blood flow|tap|orifice|hole.{0,30}(tank|vessel)", ['9.3', '9.4']),
        ('viscosity', "Viscosity, Stokes' law, terminal velocity, Reynolds number", r"viscos|stokes|terminal (velocity|speed)|reynolds|poiseuille|turbulent|laminar|coefficient of viscosity", ['9.5']),
        ('surface-tension', 'Surface tension, surface energy, angle of contact, drops, bubbles, capillary rise', r"surface tension|surface energy|capillar|angle of contact|soap bubble|bubble|drop(s|let)? (of|merge|coalesce)|meniscus|excess pressure|wet|detergent", ['9.6']),
    ]),
    ('phy11-ch10', 'physics', 11, 10, 'Thermal Properties of Matter', True, [
        ('temperature-scales', 'Temperature and heat, thermometry, ideal-gas equation, absolute temperature', r"temperature scale|celsius|fahrenheit|kelvin|thermometer|absolute (zero|temperature)|thermometry", ['10.1', '10.2', '10.3', '10.4']),
        ('thermal-expansion', 'Thermal expansion (linear, area, volume); anomalous expansion of water', r"expansion|coefficient of (linear|volume|cubical|area|superficial)|expand|bimetal|anomalous|thermal stress", ['10.5']),
        ('calorimetry-change-of-state', 'Specific heat capacity, calorimetry, change of state, latent heat', r"specific heat|heat capacity|calorimet|latent heat|melting|boiling|freezing|ice|steam|change of state|sublimation|triple point|water equivalent|mixed with|mixture of ice", ['10.6', '10.7', '10.8']),
        ('heat-transfer', "Conduction, convection, radiation; thermal conductivity; black body, Stefan's and Wien's laws", r"conduct(ion|ivity)|convection|radiation|black ?body|stefan|wien|emissiv|absorptiv|thermal resistance|rod.{0,30}(ends|temperature)|radiat(es|ed|ing)|kirchhoff'?s law of radiation", ['10.9']),
        ('newtons-law-of-cooling', "Newton's law of cooling", r"newton'?s law of cooling|cools? from|rate of cooling|cooling", ['10.10']),
    ]),
    ('phy11-ch11', 'physics', 11, 11, 'Thermodynamics', True, [
        ('first-law', 'Thermal equilibrium, zeroth law, heat, internal energy and work, first law', r"zeroth|first law|internal energy|heat (supplied|given|absorbed|added)|work done (by|on) the (gas|system)|thermal equilibrium", ['11.1', '11.2', '11.3', '11.4', '11.5']),
        ('specific-heats-gases', 'Specific heat capacities of gases, Cp, Cv, Mayer relation', r"\bC ?p\b|\bC ?v\b|cp ?- ?cv|mayer|ratio of (the )?specific heats|γ|gamma|molar specific heat|specific heat at constant", ['11.6']),
        ('thermodynamic-processes', 'State variables; isothermal, adiabatic, isobaric, isochoric, cyclic processes; P-V diagrams', r"isotherm|adiabat|isobar|isochor|cyclic process|quasi-?static|P ?- ?V (diagram|graph|indicator)|state variable|equation of state|polytropic", ['11.7', '11.8']),
        ('second-law-heat-engines', 'Second law, reversible processes, heat engines, refrigerators, Carnot engine', r"second law|heat engine|carnot|efficiency of (an|the) (engine|ideal)|refrigerator|coefficient of performance|reversible|irreversible|sink|source temperature|heat pump|entropy", ['11.9', '11.10', '11.11']),
    ]),
    ('phy11-ch12', 'physics', 11, 12, 'Kinetic Theory', True, [
        ('ideal-gas-behaviour', 'Molecular nature of matter, behaviour of gases, ideal-gas laws', r"ideal gas|gas law|boyle|charles|avogadro|dalton'?s law of partial|perfect gas|PV ?= ?nRT|universal gas constant|molecular nature", ['12.1', '12.2', '12.3']),
        ('kinetic-theory-pressure', 'Kinetic theory: pressure of an ideal gas, rms speed, kinetic interpretation of temperature', r"kinetic theory|r\.?m\.?s\.?|root mean square|most probable speed|average speed of (gas )?molecules|mean speed|molecular speed|kinetic energy (of|per) (a )?(gas )?molecule|translational kinetic", ['12.4']),
        ('equipartition', 'Law of equipartition of energy; degrees of freedom; specific heats of gases and solids', r"equipartition|degrees? of freedom|monatomic|diatomic|polyatomic|specific heat capacity of (solids|gases)", ['12.5', '12.6']),
        ('mean-free-path', 'Mean free path', r"mean free path|collision frequency|number of collisions per", ['12.7']),
    ]),
    ('phy11-ch13', 'physics', 11, 13, 'Oscillations', True, [
        ('shm-kinematics', 'Periodic motion, SHM, phase, SHM and circular motion, velocity and acceleration in SHM', r"simple harmonic|\bS\.?H\.?M|oscillat|amplitude|phase|periodic motion|x ?= ?a ?(sin|cos)|displacement.{0,20}(sin|cos)|time period of oscillation|frequency of oscillation", ['13.1', '13.2', '13.3', '13.4', '13.5']),
        ('shm-force-energy', 'Force law for SHM, energy in SHM, spring-mass systems', r"energy (in|of) (a )?(simple harmonic|SHM|oscillat)|spring[- ]mass|mass (attached|suspended|hung) .{0,30}spring|springs? (in series|in parallel|connected)|restoring force|force constant", ['13.6', '13.7']),
        ('simple-pendulum', 'The simple pendulum', r"pendulum|seconds pendulum|bob", ['13.8']),
    ]),
    ('phy11-ch14', 'physics', 11, 14, 'Waves', True, [
        ('wave-motion-speed', 'Transverse and longitudinal waves, displacement relation, speed of waves (string, sound)', r"transverse|longitudinal|wave (equation|number|speed|velocity)|y ?= ?.{0,10}sin ?\(|travelling wave|progressive wave|speed of sound|velocity of sound|sound (wave|travels)|wavelength.{0,30}(sound|string)|newton'?s formula|laplace|tension in (the|a) string", ['14.1', '14.2', '14.3', '14.4']),
        ('superposition-standing-waves', 'Superposition, reflection, standing waves, normal modes of strings and pipes', r"superposition|stationary wave|standing wave|node|antinode|harmonic|overtone|fundamental (frequency|mode|note)|organ pipe|closed pipe|open pipe|resonance (tube|column)|sonometer|string (fixed|clamped)|air column", ['14.5', '14.6']),
        ('beats', 'Beats', r"\bbeats?\b|tuning forks?", ['14.7']),
        ('doppler-effect', 'Doppler effect (removed from the current syllabus)', r"doppler|apparent frequency|source (moving|approach)|observer (moving|approach)|siren|whistle.{0,40}(train|approach)", []),
    ]),
    ('phy11-x01', 'physics', 11, 15, 'Physical World (removed from current syllabus)', False, [
        ('physical-world', 'Scope of physics, fundamental forces in nature', r"fundamental forces|weak nuclear|strong nuclear force|electromagnetic force.{0,40}(gravitational|nuclear)|scope of physics|unification", []),
    ]),
    # ───────────── Physics, Class 12 ─────────────
    ('phy12-ch01', 'physics', 12, 1, 'Electric Charges and Fields', True, [
        ('charge-coulomb', "Electric charge, conductors and insulators, quantisation, Coulomb's law, superposition", r"coulomb|electric charge|quantisation of charge|charges? (q|of)|point charges?|repulsive force|attractive force|force between (two )?charges|conductors? and insulators|charging by induction|electroscope|placed at (the )?(corners|vertices)|square of side|equilateral triangle", ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6']),
        ('electric-field', 'Electric field, field due to point charges, field lines', r"electric field|field lines|lines of force|intensity|E ?= ?kq|field (at|due to) (a|the) (point|charge)", ['1.7', '1.8']),
        ('electric-dipole', 'Electric dipole: field, torque and energy in a uniform field', r"dipole", ['1.10', '1.11']),
        ('gauss-law', "Electric flux, continuous charge distributions, Gauss's law and its applications", r"gauss|flux|surface charge density|linear charge density|volume charge|infinite (line|plane|sheet|wire)|charged (sheet|shell|sphere|cylinder|wire)|spherical shell|σ|λ", ['1.9', '1.12', '1.13', '1.14']),
    ]),
    ('phy12-ch02', 'physics', 12, 2, 'Electrostatic Potential and Capacitance', True, [
        ('electric-potential', 'Electrostatic potential due to point charges, dipoles and systems; equipotential surfaces', r"electric potential|electrostatic potential|potential (at|due to|difference between)|equipotential|potential gradient|volt", ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6']),
        ('electrostatic-potential-energy', 'Potential energy of a system of charges and of a dipole in a field', r"potential energy|work done (in|to) (bring|mov|carry)|electrostatic energy", ['2.7', '2.8']),
        ('conductors-dielectrics', 'Electrostatics of conductors; dielectrics and polarisation', r"dielectric|polari[sz]ation|electrostatic shielding|inside (a|the) (hollow )?conductor|conductor.{0,30}(field|charge) inside|dielectric constant|permittivity", ['2.9', '2.10']),
        ('capacitors', 'Capacitance, parallel-plate capacitor, effect of dielectric, combination, energy stored', r"capacit|condenser|parallel plate|farad|μF|charged (to|upto)|energy stored", ['2.11', '2.12', '2.13', '2.14', '2.15', '2.16']),
    ]),
    ('phy12-ch03', 'physics', 12, 3, 'Current Electricity', True, [
        ('current-ohm-drift', "Electric current, Ohm's law, drift velocity, mobility, limitations of Ohm's law", r"drift|mobility|current density|ohm'?s law|electric current|relaxation time|number density of (free )?electrons|free electrons", ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6']),
        ('resistivity', 'Resistivity of materials, temperature dependence of resistance, colour code, combinations of resistors', r"resistivity|conductivity|temperature coefficient|colour code|color code|carbon resistor|resistance of (a|the) wire|wire.{0,40}(stretched|drawn|length doubled)|resistors? (in series|in parallel|connected)|equivalent resistance|effective resistance", ['3.7', '3.8']),
        ('electrical-power', 'Electrical energy and power', r"power (dissipat|consum|of the bulb)|bulb|heater|joule heating|heat (produced|generated|developed)|watt|kWh|electric (iron|kettle)|fuse", ['3.9']),
        ('cells-emf', 'Cells, emf, internal resistance, cells in series and parallel', r"\bemf\b|e\.m\.f|internal resistance|terminal (voltage|potential)|cells? (in series|in parallel|of emf)|battery", ['3.10', '3.11']),
        ('kirchhoff-bridge', "Kirchhoff's rules, Wheatstone bridge, meter bridge, potentiometer", r"kirchhoff|wheatstone|meter bridge|metre bridge|potentiometer|balanc(ed|ing) (point|length)|null point|galvanometer shows no|junction rule|loop rule", ['3.12', '3.13']),
    ]),
    ('phy12-ch04', 'physics', 12, 4, 'Moving Charges and Magnetism', True, [
        ('magnetic-force-on-charges', 'Magnetic force, Lorentz force, motion in a magnetic field, cyclotron, velocity selector', r"lorentz|charged particle.{0,60}magnetic|moving (charge|electron|proton).{0,40}magnetic|cyclotron|velocity selector|circular path.{0,40}magnetic|radius of (the )?(circular )?path|helical|force on (a|an) (moving )?(charge|electron|proton)|q ?v ?× ?B", ['4.1', '4.2', '4.3']),
        ('biot-savart', 'Magnetic field of a current element (Biot-Savart law), circular loop on its axis', r"biot|savart|current element|circular (coil|loop)|centre of (a|the) (circular )?(coil|loop)|axis of (a|the) (circular )?(coil|loop)|arc|semicircular", ['4.4', '4.5']),
        ('ampere-solenoid', "Ampere's circuital law, straight wire, solenoid, toroid", r"ampere'?s (circuital )?law|solenoid|toroid|long straight (wire|conductor)|infinitely long|turns per (unit )?length|magnetic field (at a distance|due to a (long|straight))", ['4.6', '4.7']),
        ('force-torque-current', 'Force between parallel currents, torque on a current loop, magnetic dipole moment', r"parallel (wires|conductors|currents)|force per unit length|definition of ampere|torque on (a|the) (current )?(loop|coil)|magnetic (dipole )?moment of (a|the) (coil|loop)|current loop", ['4.8', '4.9']),
        ('galvanometer', 'Moving coil galvanometer; conversion to ammeter and voltmeter', r"galvanometer|ammeter|voltmeter|shunt|current sensitivity|voltage sensitivity|figure of merit", ['4.10']),
    ]),
    ('phy12-ch05', 'physics', 12, 5, 'Magnetism and Matter', True, [
        ('bar-magnet', "Bar magnet, magnetic field lines, magnet as dipole, Gauss's law for magnetism, earth's magnetism", r"bar magnet|magnetic (dipole|field lines|pole)|pole strength|magnetic needle|compass|earth'?s magnetic|dip\b|declination|neutral point|gauss'?s law (for|in) magnetism|magnetic moment of (a|the) (bar|magnet)", ['5.1', '5.2', '5.3']),
        ('magnetic-materials', 'Magnetisation, intensity, susceptibility; dia-, para- and ferromagnetism; hysteresis', r"diamagnet|paramagnet|ferromagnet|susceptib|magnetisation|magnetization|permeability|curie|hysteresis|retentivity|coercivity|electromagnets?|permanent magnet|magnetic intensity", ['5.4', '5.5']),
    ]),
    ('phy12-ch06', 'physics', 12, 6, 'Electromagnetic Induction', True, [
        ('faraday-lenz', "Magnetic flux, Faraday's law, Lenz's law", r"faraday|lenz|induced (emf|current|charge)|magnetic flux|flux (linked|through|changes)|electromagnetic induction|weber", ['6.1', '6.2', '6.3', '6.4', '6.5']),
        ('motional-emf', 'Motional emf, rotating rods and coils, eddy currents', r"motional|rod .{0,40}(moving|moves|rotat|slid)|conducting rod|moving (rod|conductor|wire)|eddy current|rotating (coil|rod|disc|wheel)|metal rod|aeroplane.{0,40}wings?", ['6.6']),
        ('inductance', 'Self and mutual inductance, energy stored in an inductor', r"inductance|inductor|self[- ]induct|mutual(ly)? induct|henry|energy stored in (an|the) inductor|choke", ['6.7']),
        ('ac-generator', 'AC generator', r"generator|dynamo|alternator", ['6.8']),
    ]),
    ('phy12-ch07', 'physics', 12, 7, 'Alternating Current', True, [
        ('ac-basics', 'AC voltage across a resistor; rms values, phasors', r"r\.?m\.?s\.?|peak (value|voltage|current)|alternating (current|voltage)|phasor|ac (source|voltage|current|mains)|220 ?V|frequency of (the )?(ac|supply)", ['7.1', '7.2', '7.3']),
        ('reactance', 'AC across an inductor and a capacitor; inductive and capacitive reactance', r"reactance|impedance|leads? the|lags? (behind )?the|phase difference between (the )?(current|voltage)|purely (inductive|capacitive)", ['7.4', '7.5']),
        ('lcr-resonance', 'Series LCR circuit, resonance, quality factor, LC oscillations', r"LCR|L-C-R|resonan|quality factor|Q[- ]factor|LC (circuit|oscillat)|bandwidth|sharpness", ['7.6']),
        ('ac-power', 'Power in AC circuits, power factor, wattless current', r"power factor|wattless|average power|power (consumed|dissipated) in (an|the) (ac|circuit)|true power", ['7.7']),
        ('transformers', 'Transformers', r"transformer|step[- ](up|down)|primary (coil|winding)|secondary (coil|winding)|turns ratio", ['7.8']),
    ]),
    ('phy12-ch08', 'physics', 12, 8, 'Electromagnetic Waves', True, [
        ('displacement-current', 'Displacement current', r"displacement current|maxwell", ['8.1', '8.2']),
        ('em-waves', 'Electromagnetic waves: nature, sources, energy, intensity, momentum', r"electromagnetic wave|e\.?m\.? wave|E0|B0|oscillating (electric|magnetic)|radiation pressure|intensity of (the )?(wave|radiation|light)|plane electromagnetic|speed of (light|em)|ε0 ?μ0|μ0 ?ε0", ['8.3']),
        ('em-spectrum', 'Electromagnetic spectrum and uses', r"spectrum|x-rays?|gamma rays|infra-?red|ultraviolet|microwave|radio waves|visible (light|region)|uv\b|ir\b", ['8.4']),
    ]),
    ('phy12-ch09', 'physics', 12, 9, 'Ray Optics and Optical Instruments', True, [
        ('mirrors', 'Reflection by spherical mirrors, mirror formula', r"mirror|concave mirror|convex mirror|reflect(ion|ed|ing) surface|plane mirror", ['9.1', '9.2']),
        ('refraction-tir', 'Refraction, refractive index, apparent depth, total internal reflection, optical fibres', r"refract(ive|ion)|snell|apparent depth|real depth|total internal reflection|critical angle|optical fibre|optical fiber|mirage|refractive index", ['9.3', '9.4']),
        ('lenses', "Refraction at spherical surfaces, lenses, lens maker's formula, power, combinations", r"lens|lens maker|focal length|power of (a|the) (lens|combination)|dioptre|diopter|convex|concave|spherical surface|image (is|formed)|magnification|virtual image|real image", ['9.5']),
        ('prism-dispersion', 'Refraction through a prism, minimum deviation, dispersion', r"prism|deviation|dispersion|angle of minimum|rainbow|scattering", ['9.6']),
        ('optical-instruments', 'Optical instruments: eye, microscopes, telescopes', r"microscope|telescope|magnifying power|eyepiece|objective|near point|far point|least distance of distinct|resolving power|myopi|hypermetrop|astigmat|binocular|eye lens", ['9.7']),
    ]),
    ('phy12-ch10', 'physics', 12, 10, 'Wave Optics', True, [
        ('huygens', "Wavefronts, Huygens principle, reflection and refraction using wavefronts", r"wavefront|huygen|wave theory|secondary wavelets", ['10.1', '10.2', '10.3']),
        ('interference', "Coherent sources, interference, Young's double-slit experiment, fringe width", r"interference|young'?s (double|experiment)|double[- ]slit|fringe|coherent|constructive|destructive|path difference|bright band|dark band|YDSE", ['10.4', '10.5']),
        ('diffraction', 'Diffraction at a single slit, resolving power, validity of ray optics', r"diffraction|single slit|central maximum|fresnel distance|resolving power", ['10.6']),
        ('polarisation', "Polarisation, Malus's law, Brewster's angle, polaroids", r"polari[sz]|malus|brewster|polaroid|analyser|unpolari[sz]ed|plane polari", ['10.7']),
    ]),
    ('phy12-ch11', 'physics', 12, 11, 'Dual Nature of Radiation and Matter', True, [
        ('photoelectric-effect', "Electron emission, photoelectric effect, Einstein's equation, photons", r"photoelectr|work function|threshold (frequency|wavelength)|stopping potential|cut-?off (voltage|potential)|einstein'?s (photoelectric )?equation|photon|electron emission|photocell|saturation current|kinetic energy of (the )?(emitted )?photoelectrons", ['11.1', '11.2', '11.3', '11.4', '11.5', '11.6', '11.7']),
        ('matter-waves', 'Wave nature of matter, de Broglie wavelength, Davisson-Germer experiment', r"de ?broglie|matter wave|wave nature of matter|davisson|germer|wavelength (associated|of an electron|of a proton)|electron microscope", ['11.8']),
    ]),
    ('phy12-ch12', 'physics', 12, 12, 'Atoms', True, [
        ('rutherford-model', "Alpha-particle scattering, Rutherford's nuclear model, distance of closest approach", r"rutherford|alpha[- ]particle scattering|α-particle scattering|closest approach|impact parameter|gold foil|nuclear model", ['12.1', '12.2']),
        ('bohr-spectra', "Atomic spectra, Bohr model, energy levels, hydrogen spectral series, de Broglie's explanation", r"bohr|hydrogen (atom|spectrum|like)|spectral (line|series)|lyman|balmer|paschen|brackett|pfund|energy level|ground state|excited state|orbit|ionisation (energy|potential)|ionization (energy|potential)|rydberg|line spectr|emission spectr|transition", ['12.3', '12.4', '12.5', '12.6']),
    ]),
    ('phy12-ch13', 'physics', 12, 13, 'Nuclei', True, [
        ('nuclear-composition-size', 'Atomic masses, composition and size of the nucleus, isotopes, isobars', r"nuclear (radius|density|size)|radius of (the )?nucleus|isotope|isobar|isotone|nucleons?|atomic mass unit|\bu\b ?=|mass number|density of (the )?nucle", ['13.1', '13.2', '13.3']),
        ('binding-energy', 'Mass-energy equivalence, mass defect, binding energy per nucleon, nuclear force', r"binding energy|mass defect|mass-energy|E ?= ?mc|nuclear force|per nucleon|Q[- ]value", ['13.4', '13.5']),
        ('radioactivity', 'Radioactivity: decay law, half-life, alpha, beta, gamma decay', r"radioactiv|half[- ]life|decay (constant|law)|mean life|disintegrat|alpha decay|beta decay|gamma decay|α-decay|β-decay|activity|becquerel|curie\b|emits? (an? )?(alpha|beta|α|β)", ['13.6']),
        ('nuclear-energy', 'Nuclear energy: fission, fusion, reactors', r"fission|fusion|chain reaction|nuclear reactor|moderator|control rods|thermonuclear|critical mass|breeder", ['13.7']),
    ]),
    ('phy12-ch14', 'physics', 12, 14, 'Semiconductor Electronics', True, [
        ('semiconductor-basics', 'Metals, conductors and semiconductors; band theory; intrinsic and extrinsic semiconductors', r"semiconductor|band gap|energy band|valence band|conduction band|forbidden|intrinsic|extrinsic|n-type|p-type|dop(ed|ing)|donor|acceptor|holes?|charge carriers|germanium|silicon", ['14.1', '14.2', '14.3', '14.4']),
        ('pn-junction-diode', 'p-n junction, depletion region, semiconductor diode, forward and reverse bias', r"p-?n junction|depletion|barrier potential|forward bias|reverse bias|junction diode|diode|knee voltage|breakdown", ['14.5', '14.6']),
        ('diode-applications', 'Diode as a rectifier; Zener diode, LED, photodiode, solar cell (NEET syllabus)', r"rectifi|half[- ]wave|full[- ]wave|ripple|zener|voltage regulator|\bLED\b|light emitting diode|photodiode|photo-diode|solar cell|bridge rectifier", ['14.7']),
        ('logic-gates', 'Logic gates: OR, AND, NOT, NAND, NOR (NEET syllabus; not in the current NCERT book)', r"logic gate|\bNAND\b|\bNOR\b|\bAND gate|\bOR gate|\bNOT gate|\bXOR|truth table|boolean|digital (circuit|signal)", []),
        ('transistors', 'Junction transistor, amplifier, oscillator (removed from the current syllabus)', r"transistor|amplifier|common[- ](emitter|base|collector)|current gain|\bβ\b.{0,20}transistor|n-p-n|p-n-p|npn|pnp|emitter|collector|oscillator", []),
    ]),
    ('phy12-x15', 'physics', 12, 15, 'Communication Systems (removed from current syllabus)', False, [
        ('communication-systems', 'Communication systems: modulation, bandwidth, propagation of waves', r"modulat|demodulat|communication|bandwidth|antenna|sky wave|space wave|ground wave|ionosphere|carrier wave|transmitter|receiver|line of sight|TV (tower|transmission)", []),
    ]),
    # ───────────── Chemistry, Class 11 ─────────────
    ('che11-ch01', 'chemistry', 11, 1, 'Some Basic Concepts of Chemistry', True, [
        ('matter-measurement', 'Importance and nature of matter, properties, measurement, uncertainty, significant figures', r"significant figures|scientific notation|precision|accuracy|SI unit|mixture|homogeneous mixture|heterogeneous mixture|pure substance|element or compound", ['1.0', '1.1', '1.2', '1.3', '1.4']),
        ('laws-of-combination', "Laws of chemical combination, Dalton's atomic theory", r"law of (conservation of mass|definite proportions|multiple proportions|constant composition|reciprocal|gaseous volumes)|gay lussac|dalton'?s atomic|avogadro'?s law", ['1.5', '1.6']),
        ('mole-concept', 'Atomic and molecular masses, mole concept, molar mass, Avogadro number', r"\bmoles?\b|mole concept|avogadro|6\.022|molar mass|molecular mass|atomic mass|number of (atoms|molecules|electrons|ions|protons)|gram atom|formula mass|amu", ['1.7', '1.8']),
        ('empirical-formula', 'Percentage composition, empirical and molecular formula', r"empirical formula|molecular formula|percentage composition|percent(age)? by (mass|weight)|% of (carbon|C|hydrogen|oxygen|nitrogen)|contains? \d+(\.\d+)? ?% ", ['1.9']),
        ('stoichiometry', 'Stoichiometry, limiting reagent, concentration of solutions (molarity, molality, mole fraction)', r"stoichiometr|limiting reagent|limiting reactant|molarity|molality|mole fraction|normality|\b\d+(\.\d+)? ?M\b.{0,20}solution|volume of .{0,30} required|NTP|STP|g of .{0,40} (reacts|react|produced|formed)|excess", ['1.10']),
    ]),
    ('che11-ch02', 'chemistry', 11, 2, 'Structure of Atom', True, [
        ('atomic-models', 'Sub-atomic particles; Thomson and Rutherford models; atomic number, isotopes, isobars', r"thomson|rutherford|cathode ray|anode ray|canal ray|e/m|millikan|oil drop|proton|neutron|isotope|isobar|isotone|isoelectronic|mass number|atomic number|nucleus", ['2.1', '2.2']),
        ('quantum-theory-radiation', "Electromagnetic radiation, Planck's quantum theory, photoelectric effect, atomic spectra", r"planck|quantum theory|photoelectric|electromagnetic radiation|frequency of (the )?radiation|wave ?number|photon|threshold frequency|work function|line spectrum|emission spectrum|absorption spectrum|hydrogen spectrum|lyman|balmer|paschen|brackett|pfund|rydberg", ['2.3']),
        ('bohr-model', "Bohr's model for the hydrogen atom: radius, energy, velocity of orbits", r"bohr|orbit|stationary state|energy of (the )?electron in|radius of (the )?(first|second|third|nth|n th)|hydrogen[- ]like|He\+|Li2\+|Li\+\+|ionisation energy of hydrogen|ionization energy of (the )?hydrogen", ['2.4']),
        ('dual-nature-uncertainty', "Dual behaviour of matter (de Broglie), Heisenberg's uncertainty principle", r"de ?broglie|uncertainty|heisenberg|dual (nature|behaviour)|wavelength (associated|of an electron)|Δx|matter wave", ['2.5']),
        ('quantum-numbers-configuration', "Quantum mechanical model; orbitals, quantum numbers, nodes, Aufbau, Pauli, Hund's rule, electronic configuration", r"quantum number|orbital|azimuthal|magnetic quantum|spin quantum|principal quantum|\bnodes?\b|nodal|aufbau|pauli|hund|electronic configuration|n ?\+ ?l|schr[oö]dinger|ψ|psi|degenerate|unpaired electrons?|half-?filled|\d[spdf]\d|subshell|\bl ?= ?\d|\bm ?= ?|exchange energy", ['2.6']),
    ]),
    ('che11-ch03', 'chemistry', 11, 3, 'Classification of Elements and Periodicity in Properties', True, [
        ('periodic-table', "Need for classification; Mendeleev, modern periodic law, IUPAC names for Z > 100", r"mendeleev|dobereiner|triad|newlands|octaves|lothar meyer|moseley|periodic law|modern periodic table|IUPAC (name|nomenclature) .{0,40}(element|atomic number)|eka|atomic number (10[0-9]|11[0-9])|unnil|unun|ununnil", ['3.0', '3.1', '3.2', '3.3', '3.4']),
        ('blocks', 'Electronic configurations and types of elements: s, p, d, f blocks', r"\b[spdf][- ]block|group (number|\d+)|period (number|\d)|which period|which group|position (of|in) the periodic|transition elements|representative elements|inner transition|noble gas|metalloid|lanthanoid|actinoid", ['3.5', '3.6']),
        ('periodic-trends', 'Periodic trends: atomic and ionic radii, ionisation enthalpy, electron gain enthalpy, electronegativity, valence', r"ionisation (enthalpy|energy|potential)|ionization (enthalpy|energy|potential)|electron gain enthalpy|electron affinity|electronegativ|atomic radi|ionic radi|atomic size|ionic size|metallic character|periodic (trend|variation|properties)|increasing order of|decreasing order of|diagonal relationship|anomalous (properties|behaviour)|amphoteric oxides?|acidic (oxide|character)|basic (oxide|character)", ['3.7']),
    ]),
    ('che11-ch04', 'chemistry', 11, 4, 'Chemical Bonding and Molecular Structure', True, [
        ('lewis-ionic-bond', 'Kossel-Lewis approach, octet rule, formal charge, ionic bond, lattice enthalpy', r"octet|lewis (structure|dot|symbol)|formal charge|ionic bond|electrovalent|lattice (enthalpy|energy)|kossel|expanded octet|incomplete octet|odd electron", ['4.1', '4.2']),
        ('bond-parameters', "Bond parameters: length, angle, enthalpy, order; resonance; polarity, dipole moment, Fajans' rules", r"bond length|bond angle|bond enthalpy|bond energy|bond order|resonance|dipole moment|polar(ity)? (bond|molecule|character)|non-?polar|fajan|covalent character|ionic character|polarising power|polarisability", ['4.3']),
        ('vsepr', 'VSEPR theory: shapes of molecules', r"vsepr|shape of|geometry of|lone pairs?|bond pairs?|see-?saw|t-shaped|square pyramidal|trigonal (bipyramidal|planar|pyramidal)|tetrahedral|octahedral|square planar|linear (shape|molecule|structure)|bent|angular (shape|molecule)|pyramidal|planar", ['4.4']),
        ('vbt-hybridisation', 'Valence bond theory, orbital overlap, sigma and pi bonds, hybridisation', r"hybridi[sz]|sp3d2|sp3d|sp3|sp2|\bsp\b|sigma bond|pi bond|σ ?bond|π ?bond|σ and π|orbital overlap|valence bond theory|number of (σ|π|sigma|pi)", ['4.5', '4.6']),
        ('molecular-orbital-theory', 'Molecular orbital theory, bond order, magnetic behaviour of homonuclear diatomic molecules', r"molecular orbital|MOT\b|bonding (molecular )?orbital|antibonding|bond order|paramagnetic|diamagnetic|O2\+|O2-|N2\+|O2 2-|HOMO|LUMO|LCAO", ['4.7', '4.8']),
        ('hydrogen-bonding', 'Hydrogen bonding', r"hydrogen bond|H-bond|intermolecular (hydrogen|force)|intramolecular hydrogen", ['4.9']),
    ]),
    ('che11-ch05', 'chemistry', 11, 5, 'Thermodynamics', True, [
        ('first-law-enthalpy', 'System and surroundings, state functions, work, heat, internal energy, first law, enthalpy, heat capacity', r"internal energy|ΔU|∆U|first law|state function|path function|extensive|intensive|isothermal|adiabatic|reversible (expansion|process)|work done|ΔH ?= ?ΔU|∆H ?= ?∆U|Δn|heat capacity|Cp|Cv|isolated system|closed system|open system", ['5.1', '5.2']),
        ('enthalpy-changes', "Calorimetry; enthalpies of reaction, formation, combustion, atomisation, solution; Hess's law; bond enthalpy", r"enthalpy of (formation|combustion|neutrali[sz]ation|atomi[sz]ation|sublimation|solution|hydration|reaction|vapori[sz]ation|fusion|ionisation)|hess|heat of (formation|combustion|neutrali|reaction)|bomb calorimeter|calorimet|standard enthalpy|ΔfH|ΔcH|ΔrH|kJ ?mol|bond (dissociation )?enthalp|born-haber|lattice enthalpy", ['5.3', '5.4', '5.5']),
        ('spontaneity-gibbs', 'Spontaneity, entropy, Gibbs energy, second and third laws, ΔG and equilibrium', r"spontane|entropy|ΔS|∆S|gibbs|free energy|ΔG|∆G|second law|third law|feasib|disorder|randomness", ['5.6', '5.7']),
    ]),
    ('che11-ch06', 'chemistry', 11, 6, 'Equilibrium', True, [
        ('equilibrium-constant', 'Equilibrium in physical and chemical processes; law of mass action; Kc, Kp, Q; homogeneous and heterogeneous equilibria', r"equilibrium constant|\bK ?c\b|\bK ?p\b|Kp ?= ?Kc|law of (mass action|chemical equilibrium)|reaction quotient|degree of dissociation|dynamic equilibrium|heterogeneous equilibri|homogeneous equilibri|at equilibrium|equilibrium (mixture|concentration)|⇌|<=>", ['6.0', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7']),
        ('le-chatelier', "Factors affecting equilibria: Le Chatelier's principle", r"le ?chatelier|shift (the )?equilibrium|equilibrium (shifts|will shift)|effect of (pressure|temperature|catalyst|inert gas) on (the )?equilibrium|addition of (an )?inert gas|favou?r(s|ed)? (the )?(forward|backward)|haber", ['6.8']),
        ('acids-bases-ph', 'Ionic equilibrium; acids, bases and salts (Arrhenius, Brønsted-Lowry, Lewis); ionisation constants; pH; hydrolysis', r"\bpH\b|pOH|pKa|pKb|\bKa\b|\bKb\b|\bKw\b|ionic product of water|conjugate (acid|base)|bronsted|brønsted|lowry|lewis acid|lewis base|arrhenius (acid|base)|weak (acid|base)|strong (acid|base)|ostwald|dilution law|hydrolysis|salt of (weak|strong)|degree of ionisation|degree of ionization|\[H\+\]|\[H3O\+\]|\[OH-\]|polybasic", ['6.9', '6.10', '6.11']),
        ('buffers', 'Buffer solutions, Henderson equation', r"buffer|henderson", ['6.12']),
        ('solubility-product', 'Solubility equilibria of sparingly soluble salts, Ksp, common ion effect', r"solubility product|\bK ?sp\b|sparingly soluble|common ion|precipitat|solubility of (AgCl|BaSO4|CaF2|Ag2CrO4|Mg\(OH\)2|PbI2|.{0,10}in water)", ['6.13']),
    ]),
    ('che11-ch07', 'chemistry', 11, 7, 'Redox Reactions', True, [
        ('redox-oxidation-number', 'Classical and electron-transfer ideas of redox, oxidation number, types of redox reactions, balancing', r"redox|oxidation (number|state)|oxidi[sz]ing agent|reducing agent|oxidant|reductant|disproportionat|comproportionat|balanc(e|ed|ing).{0,30}equation|half[- ]reaction|n-factor|equivalent weight|gets? oxidi[sz]ed|gets? reduced|oxidised|reduced", ['7.0', '7.1', '7.2', '7.3']),
        ('electrode-processes', 'Redox reactions and electrode processes', r"electrode process|galvanic|daniell|salt bridge|electrode potential", ['7.4']),
    ]),
    ('che11-ch08', 'chemistry', 11, 8, 'Organic Chemistry – Some Basic Principles and Techniques', True, [
        ('structure-representation', 'Tetravalence of carbon, hybridisation in organic compounds, structural representations', r"tetravalen|bond-line|condensed (structural )?formula|hybridi[sz]ation (of|state of) (the )?carbon|wedge|dash|fischer projection", ['8.1', '8.2', '8.3']),
        ('classification-nomenclature', 'Classification of organic compounds, functional groups, homologous series, IUPAC nomenclature', r"IUPAC|nomenclature|correct name|name of the (compound|following)|homologous|functional group|methyl.{0,6}(propane|butane|pentane|hexane)|\b(prop|but|pent|hex|hept|oct)an-?\d|-\d-(ol|ene|yne|one|al)\b|chain|parent chain|substituent", ['8.4', '8.5']),
        ('isomerism', 'Structural isomerism and stereoisomerism (geometrical, optical)', r"isomer|chiral|enantiomer|diastereomer|racemi|optical(ly)? activ|meso|geometrical|cis|trans|\bE\b.{0,6}\bZ\b|R and S|R\/S|asymmetric carbon|stereo|tautomer|metamer|conformer|conformation", ['8.6']),
        ('reaction-mechanism-concepts', 'Bond fission, carbocations, carbanions, free radicals, nucleophiles, electrophiles; inductive, resonance, electromeric effects, hyperconjugation; reaction types', r"carbocation|carbanion|free radical|carbene|nucleophil|electrophil|inductive effect|\+I|-I effect|−I|resonance (effect|structures?)|mesomeric|electromeric|hyperconjugation|homolytic|heterolytic|stability of|most stable|least stable|reactive intermediate|\+R|-R effect|acidic strength|basic strength|order of (acidity|basicity|stability)", ['8.7']),
        ('purification-analysis', 'Purification (crystallisation, distillation, chromatography), qualitative and quantitative analysis', r"chromatograph|distillation|crystalli[sz]ation|sublimation|steam distillation|fractional|lassaigne|sodium fusion|kjeldahl|dumas|carius|prussian blue|estimation of (nitrogen|halogen|sulphur|carbon|phosphorus)|R ?f value|purification|differential extraction|qualitative analysis|quantitative analysis|Liebig", ['8.8', '8.9', '8.10']),
    ]),
    ('che11-ch09', 'chemistry', 11, 9, 'Hydrocarbons', True, [
        ('alkanes', 'Alkanes: preparation (Wurtz, Kolbe, decarboxylation), properties, conformations, halogenation', r"alkane|wurtz|kolbe|methane|ethane|propane|butane|conformation|staggered|eclipsed|newman|sawhorse|decarboxylation|free radical (halogenation|substitution)|isobutane|neopentane|cracking|pyrolysis", ['9.0', '9.1', '9.2']),
        ('alkenes', 'Alkenes: preparation, Markovnikov and anti-Markovnikov addition, ozonolysis, oxidation, polymerisation', r"alkene|ethene|ethylene|propene|butene|markovnik|anti-?markovnik|peroxide effect|kharasch|ozonolysis|baeyer|dehydrohalogenation|dehydration of alcohol|hydroboration|addition of (HBr|HCl|HX|bromine|water)|zaitsev|saytzeff|lindlar", ['9.3']),
        ('alkynes', 'Alkynes: preparation, acidic character, addition reactions', r"alkyne|ethyne|acetylene|propyne|butyne|acidic (character|nature) of alkyne|terminal alkyne|NaNH2|calcium carbide|CaC2|cyclic polymeri", ['9.4']),
        ('aromatic-hydrocarbons', 'Benzene: structure, aromaticity, electrophilic substitution, directive influence', r"benzene|aromatic|aromaticity|huckel|hückel|friedel|crafts|nitration|sulphonation|sulfonation|electrophilic (aromatic )?substitution|ortho|meta|para|o,p|toluene|directing|deactivat|activat|kekul|annulene|antiaromatic|\(4n ?\+ ?2\)|arene", ['9.5']),
        ('carcinogenicity', 'Carcinogenicity and toxicity of polynuclear hydrocarbons', r"carcinogen|polynuclear|benzpyrene|benzopyrene", ['9.6']),
    ]),
    ('che11-x05', 'chemistry', 11, 10, 'States of Matter (removed from current syllabus)', False, [
        ('gases-liquids', "Gas laws, ideal and real gases, van der Waals equation, kinetic theory of gases, liquefaction, liquid state", r"van der waals|real gas|compressibility factor|critical temperature|critical pressure|liquefaction|boyle temperature|graham|effusion|diffusion of gases|rate of diffusion|kinetic (molecular )?theory of gases|r\.?m\.?s\.? (speed|velocity)|most probable (speed|velocity)|average (speed|velocity) of (gas|molecules)|dalton'?s law of partial pressure|partial pressure of|gas constant|ideal gas (equation|law)|PV ?= ?nRT|charles|boyle'?s law|surface tension|viscosity|vapour pressure of (a )?liquid|London forces|dispersion forces|dipole-dipole", []),
    ]),
    ('che11-x09', 'chemistry', 11, 11, 'Hydrogen (removed from current syllabus)', False, [
        ('hydrogen', 'Hydrogen, hydrides, water, hard water, heavy water, hydrogen peroxide', r"hydride|heavy water|D2O|hard(ness of)? water|temporary hardness|permanent hardness|calgon|zeolite|permutit|ion exchange resin|hydrogen peroxide|H2O2|ortho.{0,4}hydrogen|para.{0,4}hydrogen|syngas|water gas|deuterium|tritium|protium|perhydrol|volume strength|hydrogen economy", []),
    ]),
    ('che11-x10', 'chemistry', 11, 12, 's-Block Elements (removed from current syllabus)', False, [
        ('s-block', 'Alkali and alkaline earth metals and their compounds', r"alkali metal|alkaline earth|s-block|sodium (carbonate|hydroxide|chloride|bicarbonate|peroxide|superoxide)|solvay|castner|washing soda|baking soda|plaster of paris|gypsum|quick ?lime|slaked lime|lime ?water|lime ?stone|cement|dead burnt|BeCl2|beryllium|magnesium|calcium (carbonate|oxide|hydroxide|sulphate)|lithium|caesium|rubidium|potassium superoxide|KO2|flame colou?r|solution in liquid ammonia|ammoniated electron", []),
    ]),
    ('che11-x11', 'chemistry', 11, 13, 'p-Block Elements: Groups 13 and 14 (NEET syllabus; not in the current NCERT book)', True, [
        ('group-13', 'Group 13: boron, aluminium; borax, boric acid, diborane, alums', r"boron|borax|boric acid|diborane|B2H6|borazine|borazole|aluminium|alum\b|potash alum|thallium|gallium|indium|inert pair|group 13|BF3|AlCl3|boron trifluoride|electron deficient", []),
        ('group-14', 'Group 14: carbon, silicon; allotropes, oxides, silicates, silicones, zeolites', r"silicon|silica|silicate|silicone|silicon carbide|carborundum|carbon monoxide|carbon dioxide|CO2|diamond|graphite|fullerene|allotrop|catenation|group 14|tin|lead|germanium|SiO2|SiCl4|zeolite|ZSM-5|dry ice|producer gas|water gas", []),
    ]),
    ('che11-x14', 'chemistry', 11, 14, 'Environmental Chemistry (removed from current syllabus)', False, [
        ('environmental-chemistry', 'Atmospheric, water and soil pollution; green chemistry', r"pollut|smog|acid rain|ozone (layer|hole|depletion)|greenhouse|global warming|BOD|COD|biochemical oxygen|eutrophication|green chemistry|particulate|PAN\b|troposph|stratosph|pesticide|fluoride (in|pollution)|CFC|chlorofluorocarbon", []),
    ]),
    # ───────────── Chemistry, Class 12 ─────────────
    ('che12-ch01', 'chemistry', 12, 1, 'Solutions', True, [
        ('concentration-solubility', "Types of solutions, concentration terms, solubility, Henry's law", r"henry|solubility of (a )?gas|types of solutions|mass percentage|ppm|parts per million|molality|molarity|mole fraction|w/w|w/v|v/v|concentration of (a|the) solution", ['1.0', '1.1', '1.2', '1.3']),
        ('raoult-ideal-solutions', "Vapour pressure of solutions, Raoult's law, ideal and non-ideal solutions, azeotropes", r"raoult|vapou?r pressure|ideal solution|non-?ideal|positive deviation|negative deviation|azeotrop|minimum boiling|maximum boiling|ΔmixH|ΔmixV|∆mix", ['1.4', '1.5']),
        ('colligative-properties', 'Colligative properties: relative lowering of vapour pressure, elevation of boiling point, depression of freezing point, osmotic pressure', r"colligative|osmo|elevation (in|of) (the )?boiling|depression (in|of) (the )?freezing|freezing point|boiling point (of|elevation)|\bK ?f\b|\bK ?b\b|cryoscopic|ebullioscopic|relative lowering|isotonic|hypertonic|hypotonic|reverse osmosis|semipermeable|antifreeze", ['1.6']),
        ('abnormal-molar-mass', "Abnormal molar masses, van't Hoff factor, association and dissociation", r"van'?t ?hoff|abnormal (molar|molecular) mass|association|dissociation|\bi ?=|degree of (association|dissociation)|dimeri[sz]", ['1.7']),
    ]),
    ('che12-ch02', 'chemistry', 12, 2, 'Electrochemistry', True, [
        ('galvanic-cells', 'Electrochemical and galvanic cells, electrode potential, standard hydrogen electrode, electrochemical series', r"galvanic|daniell|electrochemical (cell|series)|cell (reaction|representation|potential)|E°|E ?o ?cell|standard (electrode|reduction|oxidation) potential|reduction potential|SHE\b|standard hydrogen electrode|salt bridge|anode|cathode|electrochemical", ['2.0', '2.1', '2.2']),
        ('nernst-gibbs', 'Nernst equation, equilibrium constant from cell potential, ΔG of cell reactions', r"nernst|0\.059|2\.303 ?RT|log ?\[|nFE|ΔG ?= ?-?nFE|∆G ?= ?-?nFE|equilibrium constant .{0,40}(cell|E°)|concentration cell|pH of (the )?(solution|electrode).{0,40}potential", ['2.3']),
        ('conductance', 'Conductance, conductivity, molar conductivity, Kohlrausch law', r"conductanc|conductivity|molar conductivity|equivalent conductivity|Λ|kohlrausch|limiting molar|cell constant|siemens|\bS ?cm|specific conductance|resistance of (a|the) (conductivity )?cell", ['2.4']),
        ('electrolysis', "Electrolytic cells, electrolysis, Faraday's laws, products of electrolysis", r"electroly(sis|tic|sed|zed)|faraday'?s (first|second|law)|\bfaraday\b|96500|coulombs? of (electricity|charge)|deposited|liberated at|electroplat|ampere for|current of .{0,20}(passed|for)", ['2.5']),
        ('batteries-corrosion', 'Batteries (dry cell, mercury cell, lead storage, Ni-Cd), fuel cells, corrosion', r"battery|batteries|dry cell|leclanche|mercury cell|lead storage|accumulator|nickel-cadmium|Ni-Cd|fuel cell|corrosion|rust|galvani[sz]|cathodic protection|sacrificial", ['2.6', '2.7', '2.8']),
    ]),
    ('che12-ch03', 'chemistry', 12, 3, 'Chemical Kinetics', True, [
        ('rate-law-order', 'Rate of reaction, rate law, rate constant, order and molecularity', r"rate of (the )?reaction|rate law|rate constant|order of (the )?reaction|molecularity|rate ?= ?k|average rate|instantaneous rate|elementary (reaction|step)|rate determining|slowest step|units? of (the )?rate constant|initial rate", ['3.0', '3.1', '3.2']),
        ('integrated-rate-half-life', 'Integrated rate equations, zero and first order reactions, half-life, pseudo first order', r"half[- ]life|t ?1/2|t½|first order|zero order|second order|integrated rate|pseudo|99(\.9)? ?%|completion|ln ?\[|log ?\(a|radioactive decay|decay (of|constant)", ['3.3']),
        ('arrhenius-catalysis', 'Temperature dependence of rate, Arrhenius equation, activation energy, catalysts', r"arrhenius|activation energy|\bEa\b|temperature coefficient|frequency factor|pre-?exponential|catalyst|effect of temperature on (the )?rate|rate (doubles|becomes double)|10 ?°?C rise", ['3.4']),
        ('collision-theory', 'Collision theory of chemical reactions', r"collision theory|effective collisions?|collision frequency|orientation|steric factor|threshold energy", ['3.5']),
    ]),
    ('che12-ch04', 'chemistry', 12, 4, 'The d- and f-Block Elements', True, [
        ('transition-elements-properties', 'Position, electronic configuration and general properties of transition elements (oxidation states, magnetic moment, colour, catalysis, interstitial compounds, alloys)', r"transition (metal|element|series)|d-block|3d series|first (transition|row)|magnetic moment|spin[- ]only|BM\b|bohr magneton|variable oxidation|colou?red (ions?|compounds?)|interstitial|alloy|catalytic (property|activity)|Sc\b|Ti\b|Cr\b|Mn\b|Fe\b|Co\b|Ni\b|Cu\b|Zn\b|scandium|titanium|vanadium|chromium|manganese|zinc|copper|E°.{0,10}M2\+|enthalpy of atomi[sz]ation", ['4.0', '4.1', '4.2', '4.3']),
        ('important-compounds', 'Potassium dichromate and potassium permanganate', r"dichromate|K2Cr2O7|permanganate|KMnO4|chromate|manganate|MnO4|Cr2O7|pyrolusite|chromite", ['4.4']),
        ('lanthanoids-actinoids', 'Lanthanoids and actinoids; lanthanoid contraction', r"lanthan|actin|f-block|4f|5f|cerium|europium|gadolinium|lutetium|uranium|thorium|plutonium|misch metal|inner transition", ['4.5', '4.6']),
        ('applications', 'Applications of d- and f-block elements', r"applications? of (d|f|the transition)|uses of (d|transition)", ['4.7']),
    ]),
    ('che12-ch05', 'chemistry', 12, 5, 'Coordination Compounds', True, [
        ('werner-nomenclature', "Werner's theory, ligands, coordination number, denticity, IUPAC nomenclature, EAN", r"werner|ligand|coordination (number|sphere|entity|compound)|denticity|bidentate|ambidentate|chelat|EDTA|IUPAC name of .{0,40}\[|\[(Co|Fe|Cr|Ni|Cu|Pt|Mn|Ag|Zn)|primary valency|secondary valency|homoleptic|heteroleptic|effective atomic number|EAN|double salt|complex (ion|compound)", ['5.0', '5.1', '5.2', '5.3']),
        ('isomerism-coordination', 'Isomerism in coordination compounds (geometrical, optical, linkage, ionisation, hydrate, coordination)', r"isomer|geometrical|optical|linkage|ionisation isomer|ionization isomer|hydrate isomer|coordination isomer|fac|mer|cis|trans", ['5.4']),
        ('bonding-cft', 'Bonding: VBT, crystal field theory, CFSE, spectrochemical series, colour, magnetic properties', r"crystal field|CFSE|Δo|Δt|∆o|spectrochemical|strong field|weak field|low spin|high spin|inner orbital|outer orbital|d2sp3|sp3d2|dsp2|valence bond theory|t2g|eg\b|pairing energy|colou?r of (the )?complex|magnetic (moment|behaviour) of .{0,30}\[|paramagnetic|diamagnetic", ['5.5']),
        ('carbonyls-applications', 'Bonding in metal carbonyls; importance and applications of coordination compounds', r"carbonyl|Ni\(CO\)|Fe\(CO\)|synergic|back bonding|π-back|applications? of coordination|cisplatin|haemoglobin|chlorophyll|vitamin B12|wilkinson|qualitative analysis.{0,20}complex|EDTA.{0,20}hardness|biological", ['5.6', '5.7']),
    ]),
    ('che12-ch06', 'chemistry', 12, 6, 'Haloalkanes and Haloarenes', True, [
        ('classification-nature', 'Classification, nomenclature and nature of the C–X bond', r"haloalkane|haloarene|alkyl halide|aryl halide|C-X bond|C–X|allylic halide|benzylic halide|vinylic halide", ['6.0', '6.1', '6.2', '6.3']),
        ('preparation', 'Preparation of haloalkanes and haloarenes (from alcohols, Finkelstein, Swarts, Sandmeyer)', r"finkelstein|swarts|sandmeyer|gattermann|SOCl2|PCl5|PCl3|thionyl chloride|halogen exchange|preparation of (haloalkanes|alkyl halides|haloarenes)", ['6.4', '6.5']),
        ('reactions-mechanism', 'Physical properties; SN1, SN2, elimination, reactions with metals (Wurtz, Wurtz-Fittig, Grignard), reactions of haloarenes', r"SN1|SN2|S ?N ?1|S ?N ?2|nucleophilic substitution|elimination|E1|E2|β-elimination|walden|inversion|racemi[sz]ation|grignard|wurtz-?fittig|fittig|dow'?s process|aryl halide.{0,40}(less reactive|nucleophilic)|chlorobenzene|bromobenzene|alcoholic KOH|aqueous KOH|retention|optical(ly)? activ|chiral|enantiomer", ['6.6', '6.7']),
        ('polyhalogen-compounds', 'Polyhalogen compounds: DCM, chloroform, iodoform, CCl4, freons, DDT', r"chloroform|CHCl3|iodoform|CHI3|carbon tetrachloride|CCl4|freon|DDT|dichloromethane|phosgene|polyhalogen", ['6.8']),
    ]),
    ('che12-ch07', 'chemistry', 12, 7, 'Alcohols, Phenols and Ethers', True, [
        ('classification-structure', 'Classification, nomenclature and structures of alcohols, phenols and ethers', r"(primary|secondary|tertiary) alcohol|classification of alcohols|monohydric|dihydric|trihydric|structure of (alcohols|phenols|ethers)", ['7.0', '7.1', '7.2', '7.3']),
        ('alcohols-phenols', 'Preparation, properties and reactions of alcohols and phenols (acidity, Lucas test, Reimer-Tiemann, Kolbe, dehydration, oxidation)', r"alcohol|phenol|lucas|reimer|tiemann|kolbe'?s reaction|cumene|hydroboration|acidity of (phenol|alcohol)|picric acid|salicyl|dehydration|esterification|ethanol|methanol|glycol|glycerol|butanol|propanol|phenoxide|2,4,6-tri(nitro|bromo)phenol|PCC|Victor Meyer|oxidation of (alcohols|primary alcohol)", ['7.4', '7.5']),
        ('ethers', 'Ethers: preparation (Williamson synthesis), properties, cleavage by HI', r"ether|williamson|anisole|methoxy|ethoxy|alkoxide|cleavage .{0,20}HI|epoxide", ['7.6']),
    ]),
    ('che12-ch08', 'chemistry', 12, 8, 'Aldehydes, Ketones and Carboxylic Acids', True, [
        ('carbonyl-preparation', 'Nomenclature, structure, preparation and physical properties of aldehydes and ketones (Rosenmund, Stephen, Etard, Gattermann-Koch)', r"rosenmund|stephen|etard|gattermann[- ]koch|ozonolysis.{0,40}(aldehyde|ketone)|preparation of (aldehydes|ketones)|DIBAL|carbonyl group|structure of (the )?carbonyl", ['8.0', '8.1', '8.2', '8.3']),
        ('carbonyl-reactions', 'Reactions of aldehydes and ketones: nucleophilic addition, aldol, Cannizzaro, Clemmensen, Wolff-Kishner, Tollens, Fehling, haloform', r"aldehyde|ketone|aldol|cannizzaro|clemmensen|wolff|kishner|tollen|fehling|benedict|haloform|iodoform test|silver mirror|semicarbazone|oxime|hydrazone|2,4-DNP|cyanohydrin|acetal|ketal|nucleophilic addition|benzaldehyde|acetone|acetaldehyde|formaldehyde|acetophenone|benzophenone|cross aldol|HCN", ['8.4', '8.5']),
        ('carboxylic-acids', 'Carboxylic acids: preparation, acidity, reactions (HVZ, decarboxylation, esterification, reduction)', r"carboxylic|acetic acid|benzoic acid|formic acid|oxalic|HVZ|hell-?volhard|decarboxylation|acid chloride|anhydride|ester|amide|acidity of (carboxylic|acids)|ethanoic|propanoic|COOH|soda lime|electron withdrawing.{0,30}acid", ['8.6', '8.7', '8.8', '8.9', '8.10']),
    ]),
    ('che12-ch09', 'chemistry', 12, 9, 'Amines', True, [
        ('amine-structure', 'Structure, classification and nomenclature of amines', r"(primary|secondary|tertiary) amine|classification of amines|structure of amines|quaternary ammonium", ['9.0', '9.1', '9.2', '9.3']),
        ('amine-preparation', 'Preparation of amines (Gabriel phthalimide, Hoffmann bromamide, reduction of nitro compounds, nitriles, amides)', r"gabriel|phthalimide|hoffmann? bromamide|hofmann|reduction of (nitro|nitriles|amides)|ammonolysis|nitrobenzene.{0,30}(Sn|reduc|Fe)", ['9.4']),
        ('amine-properties', 'Physical properties, basicity and reactions of amines (carbylamine, Hinsberg, acylation, nitrous acid)', r"amine|aniline|basicity|basic (strength|character|nature) of|carbylamine|isocyanide test|hinsberg|benzenesulphonyl|acylation|acetanilide|nitrous acid|methylamine|ethylamine|pKb of|N,N-dimethyl", ['9.5', '9.6']),
        ('diazonium-salts', 'Diazonium salts: preparation, properties, reactions (Sandmeyer, coupling) and importance', r"diazoni|diazoti[sz]|coupling|azo dye|sandmeyer|benzenediazonium|N2\+|gattermann reaction|HBF4|balz", ['9.7', '9.8', '9.9', '9.10']),
    ]),
    ('che12-ch10', 'chemistry', 12, 10, 'Biomolecules', True, [
        ('carbohydrates', 'Carbohydrates: classification, glucose, fructose, disaccharides, polysaccharides', r"carbohydrate|glucose|fructose|sucrose|maltose|lactose|starch|cellulose|glycogen|amylose|amylopectin|anomer|glycosidic|monosaccharide|disaccharide|polysaccharide|reducing sugar|invert sugar|mutarotation|pyranose|furanose|aldose|ketose|α-D|β-D|D-\(\+\)|osazone", ['10.0', '10.1']),
        ('proteins-enzymes', 'Amino acids, peptides, proteins (structure, denaturation), enzymes', r"amino acid|protein|peptide|polypeptide|zwitter|isoelectric|essential amino|denaturation|primary structure|secondary structure|tertiary structure|quaternary structure|α-helix|β-pleated|globular|fibrous|enzyme|glycine|alanine|lysine|cysteine|tyrosine|insulin|keratin|myosin", ['10.2', '10.3']),
        ('vitamins', 'Vitamins: classification and deficiency diseases', r"vitamin|scurvy|rickets|beri ?beri|night blindness|pernicious anaemia|ascorbic|riboflavin|thiamine|pyridoxine|cobalamin", ['10.4']),
        ('nucleic-acids', 'Nucleic acids: DNA, RNA, nucleosides, nucleotides', r"nucleic|DNA|RNA|nucleotide|nucleoside|purine|pyrimidine|adenine|guanine|cytosine|thymine|uracil|ribose|deoxyribose|double helix|phosphodiester", ['10.5']),
        ('hormones', 'Hormones', r"hormone|thyroxine|adrenaline|estrogen|testosterone|insulin.{0,20}hormone", ['10.6']),
    ]),
    ('che12-x01', 'chemistry', 12, 11, 'The Solid State (removed from current syllabus)', False, [
        ('solid-state', 'Crystalline and amorphous solids, unit cells, packing, voids, density, defects, electrical and magnetic properties', r"unit cell|crystal lattice|bcc|fcc|ccp|hcp|body[- ]centred|face[- ]centred|packing (efficiency|fraction)|coordination number of (the )?(cation|anion|atom|Na)|tetrahedral voids?|octahedral voids?|schottky|frenkel|F-centre|F centre|amorphous|crystalline solid|bravais|edge length|rock salt|zinc blende|fluorite|antifluorite|closest packing|close packed|radius ratio|crystal system|cubic (lattice|crystal|system)|density of (the )?(crystal|unit cell|metal).{0,30}(pm|Å|edge)|semiconductor.{0,20}(doping|n-type|p-type)|ferrimagnet|antiferromagnet", []),
    ]),
    ('che12-x05', 'chemistry', 12, 12, 'Surface Chemistry (removed from current syllabus)', False, [
        ('surface-chemistry', 'Adsorption, catalysis, colloids, emulsions', r"adsorp|freundlich|langmuir|colloid|sol\b|lyophilic|lyophobic|tyndall|brownian|coagulation|hardy-?schulze|peptisation|peptization|electrophoresis|emulsion|micelle|kraft temperature|CMC\b|critical micelle|gold number|protective colloid|dialysis|zeolite catalyst|shape selective|homogeneous catalysis|heterogeneous catalysis|promoter|catalytic poison|gel\b|aerosol", []),
    ]),
    ('che12-x06', 'chemistry', 12, 13, 'General Principles and Processes of Isolation of Elements (removed from current syllabus)', False, [
        ('metallurgy', 'Occurrence of metals, concentration, extraction, refining, Ellingham diagram', r"ore|metallurgy|extraction of|froth flotation|calcination|roasting|smelting|refining|zone refining|van arkel|mond process|ellingham|blast furnace|bauxite|haematite|hematite|magnetite|siderite|cryolite|malachite|cuprite|copper pyrites|zinc blende|galena|cinnabar|calamine|slag|flux|leaching|cyanide process|hall-?heroult|poling|liquation|electrolytic refining|pig iron|cast iron|wrought iron|thermite|gangue|matte|blister copper", []),
    ]),
    ('che12-x07', 'chemistry', 12, 14, 'p-Block Elements: Groups 15 to 18 (NEET syllabus; not in the current NCERT book)', True, [
        ('group-15', 'Group 15: nitrogen, phosphorus; ammonia, nitric acid, oxides, phosphine, halides, oxoacids', r"nitrogen|ammonia|NH3|nitric acid|HNO3|nitrous|N2O|NO2|N2O5|N2O3|NO\b|phosph|PH3|PCl3|PCl5|H3PO4|H3PO3|H3PO2|hypophosphorous|ostwald process|haber process|brown ring|group 15|pnicogen|arsenic|antimony|bismuth|white phosphorus|red phosphorus", []),
        ('group-16', 'Group 16: oxygen, sulphur; ozone, oxides, sulphuric acid, oxoacids', r"oxygen|ozone|O3|sulph|sulfur|SO2|SO3|H2SO4|oleum|contact process|thiosulphate|H2S|selenium|tellurium|polonium|chalcogen|group 16|oxoacids of sulphur|peroxodisulphuric|monoclinic|rhombic|dioxygen|oxide|amphoteric|basic oxide|acidic oxide|neutral oxide", []),
        ('group-17', 'Group 17: halogens; HCl, interhalogen compounds, oxoacids of halogens', r"halogen|fluorine|chlorine|bromine|iodine|HCl|HF|HBr|HI\b|interhalogen|ClF3|IF7|BrF5|IF5|oxoacids of (chlorine|halogens)|HClO4|HClO|HOCl|bleaching powder|group 17|pseudohalogen", []),
        ('group-18', 'Group 18: noble gases and xenon compounds', r"noble gas|inert gas|xenon|XeF|XeO|krypton|argon|neon|helium|radon|group 18", []),
    ]),
    ('che12-x15', 'chemistry', 12, 15, 'Polymers (removed from current syllabus)', False, [
        ('polymers', 'Classification, polymerisation, important polymers, rubber, biodegradable polymers', r"polymer|monomer|nylon|terylene|dacron|bakelite|teflon|PVC|polythene|polyethylene|polystyrene|orlon|acrilan|neoprene|buna|rubber|vulcani[sz]|isoprene|chloroprene|melamine|glyptal|PHBV|caprolactam|thermosetting|thermoplastic|elastomer|addition polymer|condensation polymer|copolymer|homopolymer|ziegler|natta|novolac|biodegradable", []),
    ]),
    ('che12-x16', 'chemistry', 12, 16, 'Chemistry in Everyday Life (removed from current syllabus)', False, [
        ('everyday-chemistry', 'Drugs, chemicals in food, cleansing agents', r"drug|analgesic|antipyretic|antibiotic|antiseptic|disinfectant|antacid|antihistamine|tranquili[sz]er|narcotic|sulpha drug|penicillin|aspirin|paracetamol|morphine|chloramphenicol|ofloxacin|dettol|bithional|saccharin|aspartame|sucralose|alitame|artificial sweetener|food preservative|antioxidant|BHA|BHT|soap|detergent|cimetidine|ranitidine|histamine|equanil|barbitur|veronal|chemotherap|receptor|enzyme inhibitor|cleansing agent|saponification", []),
    ]),
    ('che12-x17', 'chemistry', 12, 17, 'Principles Related to Practical Chemistry (NEET syllabus; not in the NCERT textbooks)', True, [
        ('practical-chemistry', 'Detection of elements and functional groups, preparation of inorganic and organic compounds, titrimetry, salt analysis', r"salt analysis|cation|anion|precipitate (of|with)|group reagent|(first|second|third|fourth|fifth|sixth|zero) group|Nessler|Cobalt nitrite|titrat|indicator|phenolphthalein|methyl orange|end point|acid-base titration|redox titration|Mohr'?s salt|ferrous ammonium|chromyl chloride|brown ring test|lime water test|test for|confirmatory test|preparation of (Mohr|potash alum|acetanilide|p-nitroacetanilide|aniline yellow|iodoform)|colour of (the )?precipitate|yellow precipitate|white precipitate|black precipitate", []),
    ]),
]

# Concepts dropped from the NEET UG 2026 syllabus inside chapters that are still in it (kept so old PYQs stay tagged;
# excluded from forecasts like the removed chapters).
REMOVED_CONCEPTS = {
    'phy11-ch14-doppler-effect',
    'phy12-ch14-transistors',
}


def concept_in_syllabus(concept_id, chapter_current):
    return chapter_current and concept_id not in REMOVED_CONCEPTS


def concept_id(chapter_id, slug):
    return f'{chapter_id}-{slug}'
