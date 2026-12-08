// Common first names (normalized: lowercase, no accents), used to split Planity's single
// "Nom" field into first and last name. Generic list: contains no client data.

const FEMALE =
  "abdonie abeline abigaelle abigail acacie acanthe adalbaude adalsinde adegrine adelaide adele adelie adeline " +
  "adeltrude adolphie adonise adrastee adrehilde adrienne agathe agilberte aglae agnane agneflete agnes agrippine " +
  "aimee alaine alais albane alberade alberte alcidie alcine alcyone aldegonde aleth alexandra alexandrine " +
  "alexanne alexia alexine alice alicia alienor aliette aline alison alix alize alla aloise aloyse alphonsine " +
  "althee amaliane amalthee amande amandine amante amarande amaranthe amaryllis ambre ambroisie amelia ameliane " +
  "amelie ameline amethyste aminte ana anaelle anais anastasia anastasie anastassia anatolie anceline andrea " +
  "andree anemone angadreme angela angele angelina angeline angelique angilberte anicee anicette anna annabelle " +
  "anne annette annick annie annonciade anouk ansberte anstrudie anthelmette antigone antoinette antonine aphelie " +
  "apolline aquiline arabelle arcadie argine ariana ariane aricie arielle arlette armance armande armandine " +
  "armeline armelle armide armine arnaude arsenie artemis arthurine asceline ascension assomption astarte asterie " +
  "astree astrid astride athalie athanasie athenais athina aube aubertine aude audeline audrey augustine aure " +
  "aurelie aurelienne aurelle auriane aurore auxane aveline avigaelle avoye axeline axelle aymardine aymonde " +
  "azalee azelie azeline barbara barbe basilisse bathilde beatrice benedicte berangere bernadette berthe bertille " +
  "betty beuve blanche blandine brigitte britanny brunehaut brunehilde camille candice capucine carine carla " +
  "carole caroline cassandra catherine cathy cecile cecilia celeste celestine celia celine chantal charlaine " +
  "charlene charline charlotte chloe christelle christiane christine chrystel cindy claire clara clarisse claude " +
  "claudette claudie claudine clelie clemence clementine clio cloe clotilde colette coline conception coralie " +
  "coraline corentine corinne cyrielle daniele danielle daphne daria debora deborah delphine denise diane " +
  "dieudonnee dominique doriane dorine dorothee douce edith edmee edvige edwige ekaterina elena eleonore elia " +
  "eliane elisa elisabeth elise ella ellynn elodie eloise elsa emeline emerance emerencie emilie emma emmanuela " +
  "emmanuelle emmelie ernestine estelle esther eudoxie eugenie eulalie euphrasie eusebie eva evangeline eve " +
  "evelyne fabienne fanny fantine fatima fatine faustine felicie flavie fleur flora flore florence florie florine " +
  "fortunee france francette francia francine francoise frederique gabrielle gaelle gail galina garance genevieve " +
  "georgette geraldine gerberge germaine gertrude ghislaine ghislene ginette gisele gislene guenievre guilhemine " +
  "guillemette gustavine gwenaelle helena harmonie helene heloise henriette hermine honorine hortense huguette ilse ines " +
  "ingrid ioulia irene irina iris isa isabelle iseult ismerie iuliia jacinthe jacqueline jade janine jeanine " +
  "jeanne jeannine jehanne jenifer jennifer jennyfer jessica joanna jocelyne joelle johanna joselyne josephine " +
  "josette josiane judith judy julia juliana julie juliette jumana justine kaetlyne karine kathia katia kelly " +
  "kenza khady kristina laetitia larisa larissa laura laurane laure laureline laurence laurene lauriane laurie " +
  "laurine lea leila lena leonie leonne leopoldine lidya lilia liliane lilou lina linda lisa lise lola lora " +
  "loredana lorraine lou louise louisette lucie lucienne lucile lucille ludivine ludmila lydia lydie lysiane " +
  "lyudmila madeleine madison maelle maelys maena maeva magali maguelone mahaut malaurie mallaury manon marceline " +
  "margaux margerite margot marguerite marianne marie marina marine marion marjorie marlene marthe martine " +
  "maryline maryne maryse mathilda mathilde maud maureen mauricette maxellende megan megane melanie melina " +
  "melisande melissa melissandre melodie mia michele micheline mildrede mireille miriam moisette monique morgane " +
  "muriel murielle mylene myriam nadege nadia nadine nancy natacha natalia natalya nathalie nelly nicole nina " +
  "nine noa noelle noemie nolwenn noria oceane odette odile oksana olga olive olivia olympe ombline ophelie " +
  "oriande oriane orlane oxana ozanne pascale patricia paule paulette pauline pecine pelagie penelope perrine " +
  "petronille philippine philomene primerose priscille prudence pulcherie quentine quieta quintia rachel " +
  "raphaelle raymonde rebecca regine reine rejeanne renee rita rolande romane rosalie rose roseline roselyne " +
  "rosine roxane sabine sabrina salome sandra sandrine sarah satine segolene severine sibylle sidonie simone " +
  "sixtine solange solene soline sonia sophie stacie stacy stephanie susan suzanne suzette suzon svetlana " +
  "swassane sylvaine sylviane sylvie tamara tara tatiana thais theodora therese tiffany tina tiphaine typhanie " +
  "ursule valentine valerie vanessa veronique victoire vinciane violette virginie viviane xaviere yamina yasmine " +
  "yolande ysaline yseult yulia yvette yvonne zoe zoeva";

const MALE =
  "aaron abdon abel abelard abelin abondance abraham absalon acace achaire achille adalard adalbald adalberon " +
  "adalbert adalric adam adegrin adel adelin adelphe adenet adeodat adhemar adjutor adolphe adonis adrien agapet " +
  "agathange agathon agilbert agnan agrippin aimable aime alain alban alberic albert alcibiade alcide alcime " +
  "aldonce aldric aleaume alexandre alexis alliaume almine almire alois alphee alphonse alpinien alverede amalric " +
  "amandin amant ambroise amedee amelien amiel amour anael anastase anatole ancelin andeol andoche andre ange " +
  "angilbe angilran angoustan anicet annibal ansbert anselme anthelme antide antoine antonin apollinaire aquilin " +
  "arcade archambaud archibald arian ariste aristide armand armel armin arnaud arnould arolde arsene arthaud " +
  "artheme arthur ascelin athanase aubry audebert audouin audran auguste aurele aurian auxence axel aymard " +
  "aymeric aymon balthazar baptiste barnabe barthelemy bartimee basile bastien baudouin benigne benjamin benoit " +
  "beranger berard bernard bertrand blaise bohemond bon boniface bouchard briac brice brieuc bruno calixte " +
  "camelien camillien candide caribert carloman cassien cedric celestin celien cesaire cesar charlemagne charles " +
  "childebert chilperic chretien christian christodule christophe chrysole chrysostome clarence claudien cleandre " +
  "clement clery clotaire clovis colin come constant constantin corentin cyprien cyriaque cyrille damien daniel " +
  "david delphin denis desire didier dieudonne dimitri dorian edgard edmond edouard eleuthere elie elisee elzear " +
  "emeric emerson emile emmanuel enguerrand epiphane eric ernest etienne eubert eudes eudoxe eugene eusebe " +
  "eustache evariste evrard fabien fabrice falba fantin felicite felix ferdinand fiacre fidele firmin flavien " +
  "flodoard florent florestan florian fortune foulques francisque francois frederic fulbert fulcran fulgence " +
  "gabin gabriel gael garnier gaspar gaspard gaston gatien gaud gautier gavin gedeon geoffroy georges gerard " +
  "geraud gerbert germain gervais ghislain gilbert gilles girart gislebert gondebaud gonthier gontran gonzague " +
  "gregoire guerin gui guillaume gustave guy guyot hardouin hector hedelin helier henri henry herbert herluin " +
  "herve hilaire hildebert hincmar honore hubert hugo hugues illan innocent isidore jacques japhet jason jean " +
  "jeannel jeannot jeremie jerome joachim joanny job jocelyn joe joel johan jonas jonathan joseph josse josselin " +
  "jourdain jude judicael jules julien juste justin lambert landry laurent lazare leandre leon leonard leopold " +
  "leu leufroy libere lietald lionel loic longin lorrain lothaire louis loup luc lucas lucien ludolphe ludovic " +
  "lyonel macaire malo mamert manasse marc marceau marcel marcelin marius martial martin mathurin matthias " +
  "matthieu maugis maurice maxence maximilien mayeul mederic melchior mence merlin merovee michael michel moise " +
  "morgan narcisse nathan nathanael naudet nehemie nestor nicephore nicolas noe noel norbert normand octave " +
  "odilon odon oger olivier oury pacome palemon parfait pascal paterne patrice patrick paul pepin perceval " +
  "philemon philibert philippe pie pierre pierrick prosper quentin rachid raoul raphael raymond regis rejean remi " +
  "renaud rene reybaud richard robert roch rodolphe rodrigue roger roland romain romeo romuald ronan roselin " +
  "salomon samuel sauveur savin savinien sebastien seraphin serge severin sidoine sigebert sigismond silvere " +
  "simon sixte stanislas stephane sylvain sylvestre tancrede tanguy taurin theodore theodose theophile " +
  "theophraste thibault thibert thierry thomas tim timoleon timothee titien tonnin toussaint trajan tristan " +
  "turold ulysse urbain valentin valere valery venance venceslas vianney victor victorien victorin vigile vincent " +
  "vital vivien waleran wandrille xavier xenophon yann yoann yves zacharie zache zephirin";

export const FEMALE_FIRST_NAMES: ReadonlySet<string> = new Set(FEMALE.split(" "));
export const MALE_FIRST_NAMES: ReadonlySet<string> = new Set(MALE.split(" "));
