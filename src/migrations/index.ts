import * as migration_20260709_235205 from './20260709_235205';
import * as migration_20260710_001958_username_auth from './20260710_001958_username_auth';
import * as migration_20260710_223018_add_article_section from './20260710_223018_add_article_section';
import * as migration_20261017_160020_byline_profiles from './20261017_160020_byline_profiles';
import * as migration_20261017_160850_ipaaat_byline_profiles from './20261017_160850_ipaaat_byline_profiles';
import * as migration_20261018_062606_contexts from './20261018_062606_contexts';
import * as migration_20261018_113846_styles from './20261018_113846_styles';
import * as migration_20261018_123000_girlietown from './20261018_123000_girlietown';
import * as migration_20261018_131500_girlietown_samples from './20261018_131500_girlietown_samples';
import * as migration_20261018_155642_discord_announcements from './20261018_155642_discord_announcements';
import * as migration_20261019_021903_discord_settings from './20261019_021903_discord_settings';
import * as migration_20261019_022500_luixtiter from './20261019_022500_luixtiter';
import * as migration_20261020_092846_azania_maps from './20261020_092846_azania_maps';
import * as migration_20261020_140712_map_polish from './20261020_140712_map_polish';
import * as migration_20261021_043939_server_sites from './20261021_043939_server_sites';
import * as migration_20261023_030000_azania_nation from './20261023_030000_azania_nation';
import * as migration_20261023_063403_diplomacy from './20261023_063403_diplomacy';
import * as migration_20261028_054308_outposts from './20261028_054308_outposts';
import * as migration_20261028_134537_siege_alerts from './20261028_134537_siege_alerts';
import * as migration_20261028_141151_siege_sessions from './20261028_141151_siege_sessions';
import * as migration_20261028_143909_siege_sessions_utc from './20261028_143909_siege_sessions_utc';
import * as migration_20261028_235257_town_religion from './20261028_235257_town_religion';
import * as migration_20261029_102339_map_snapshot from './20261029_102339_map_snapshot';
import * as migration_20261029_123043_diplomacy_allies from './20261029_123043_diplomacy_allies';
import * as migration_20261029_155746_draft_links from './20261029_155746_draft_links';
import * as migration_20261029_232807_lists from './20261029_232807_lists';
import * as migration_20261030_090000_severe_sanction_list from './20261030_090000_severe_sanction_list';
import * as migration_20261031_231112_battles_presence from './20261031_231112_battles_presence';
import * as migration_20261101_051659_battles_respawns from './20261101_051659_battles_respawns';
import * as migration_20261101_113822_alliances from './20261101_113822_alliances';
import * as migration_20261101_131717_battles_analysis from './20261101_131717_battles_analysis';
import * as migration_20261102_090000_clayton_leaves_ia from './20261102_090000_clayton_leaves_ia';
import * as migration_20261102_100000_update_boxes from './20261102_100000_update_boxes';
import * as migration_20261104_135608_guest_role from './20261104_135608_guest_role';
import * as migration_20261104_142338_airmail_style from './20261104_142338_airmail_style';
import * as migration_20261104_142400_guest_column from './20261104_142400_guest_column';
import * as migration_20261104_150000_road_junctions from './20261104_150000_road_junctions';
import * as migration_20261104_233645_road_lanes from './20261104_233645_road_lanes';
import * as migration_20261105_120000_merge_hauptallee from './20261105_120000_merge_hauptallee';
import * as migration_20261203_002520_cartography_ranks from './20261203_002520_cartography_ranks';
import * as migration_20261203_004322_place_photos from './20261203_004322_place_photos';
import * as migration_20261203_013602_town_photos from './20261203_013602_town_photos';
import * as migration_20261203_162142_place_area_colour from './20261203_162142_place_area_colour';
import * as migration_20261203_162937_abroad_photos from './20261203_162937_abroad_photos';
import * as migration_20261203_164849_join_area_colour_and_abroad_photos from './20261203_164849_join_area_colour_and_abroad_photos';
import * as migration_20261208_120000_pesimkos_initiator from './20261208_120000_pesimkos_initiator';
import * as migration_20261222_134413_bedrock_name from './20261222_134413_bedrock_name';
import * as migration_20261222_150000_bedrock_names_moved from './20261222_150000_bedrock_names_moved';
import * as migration_20261222_180246_underground_design from './20261222_180246_underground_design';
import * as migration_20261222_194513_govsec from './20261222_194513_govsec';
import * as migration_20261222_204320_neutral_maps from './20261222_204320_neutral_maps';
import * as migration_20261222_213000_off_switch from './20261222_213000_off_switch';
import * as migration_20261222_214453_govsec_director from './20261222_214453_govsec_director';
import * as migration_20261222_220739_accounts_for_all from './20261222_220739_accounts_for_all';
import * as migration_20261222_232344_owner_outside from './20261222_232344_owner_outside';
import * as migration_20261222_235000_emperor from './20261222_235000_emperor';
import * as migration_20261223_003000_no_harbour from './20261223_003000_no_harbour';
import * as migration_20261223_020000_gazette_numbers from './20261223_020000_gazette_numbers';
import * as migration_20261223_030000_about_in_character from './20261223_030000_about_in_character';
import * as migration_20261223_133533_town_descriptions from './20261223_133533_town_descriptions';
import * as migration_20261223_142007_azeegle_news from './20261223_142007_azeegle_news';
import * as migration_20261223_142100_open_azeegle_news from './20261223_142100_open_azeegle_news';
import * as migration_20261223_151021_invite_names from './20261223_151021_invite_names';
import * as migration_20261223_152000_accounts_by_name from './20261223_152000_accounts_by_name';
import * as migration_20261223_152555_player_claims from './20261223_152555_player_claims';
import * as migration_20261223_201310_azeegle_business from './20261223_201310_azeegle_business';
import * as migration_20261223_201400_azeegle_first from './20261223_201400_azeegle_first';
import * as migration_20261223_210108_open_register_and_press from './20261223_210108_open_register_and_press';
import * as migration_20261223_210300_azeegle_holding from './20261223_210300_azeegle_holding';
import * as migration_20261223_210400_press_answers_for_itself from './20261223_210400_press_answers_for_itself';
import * as migration_20261223_231322_paper_owner from './20261223_231322_paper_owner';
import * as migration_20261224_160840_company_owners from './20261224_160840_company_owners';
import * as migration_20261229_193000_year_in_review_draft from './20261229_193000_year_in_review_draft';
import * as migration_20261229_194423_place_reviews from './20261229_194423_place_reviews';
import * as migration_20261229_200000_drop_year_in_review from './20261229_200000_drop_year_in_review';
import * as migration_20261229_201417_under_construction from './20261229_201417_under_construction';
import * as migration_20261229_201418_places_being_built from './20261229_201418_places_being_built';
import * as migration_20261229_203328_azeegle_pass from './20261229_203328_azeegle_pass';
import * as migration_20261229_213000_one_oranje from './20261229_213000_one_oranje';
import * as migration_20261229_225451_visits_and_answers from './20261229_225451_visits_and_answers';
import * as migration_20261229_230215_stamp_books from './20261229_230215_stamp_books';
import * as migration_20261230_120000_own_books from './20261230_120000_own_books';
import * as migration_20261230_114500_books_are_made from './20261230_114500_books_are_made';

export const migrations = [
  {
    up: migration_20260709_235205.up,
    down: migration_20260709_235205.down,
    name: '20260709_235205',
  },
  {
    up: migration_20260710_001958_username_auth.up,
    down: migration_20260710_001958_username_auth.down,
    name: '20260710_001958_username_auth',
  },
  {
    up: migration_20260710_223018_add_article_section.up,
    down: migration_20260710_223018_add_article_section.down,
    name: '20260710_223018_add_article_section',
  },
  {
    up: migration_20261017_160020_byline_profiles.up,
    down: migration_20261017_160020_byline_profiles.down,
    name: '20261017_160020_byline_profiles',
  },
  {
    up: migration_20261017_160850_ipaaat_byline_profiles.up,
    down: migration_20261017_160850_ipaaat_byline_profiles.down,
    name: '20261017_160850_ipaaat_byline_profiles',
  },
  {
    up: migration_20261018_062606_contexts.up,
    down: migration_20261018_062606_contexts.down,
    name: '20261018_062606_contexts',
  },
  {
    up: migration_20261018_113846_styles.up,
    down: migration_20261018_113846_styles.down,
    name: '20261018_113846_styles',
  },
  {
    up: migration_20261018_123000_girlietown.up,
    down: migration_20261018_123000_girlietown.down,
    name: '20261018_123000_girlietown',
  },
  {
    up: migration_20261018_131500_girlietown_samples.up,
    down: migration_20261018_131500_girlietown_samples.down,
    name: '20261018_131500_girlietown_samples',
  },
  {
    up: migration_20261018_155642_discord_announcements.up,
    down: migration_20261018_155642_discord_announcements.down,
    name: '20261018_155642_discord_announcements',
  },
  {
    up: migration_20261019_021903_discord_settings.up,
    down: migration_20261019_021903_discord_settings.down,
    name: '20261019_021903_discord_settings',
  },
  {
    up: migration_20261019_022500_luixtiter.up,
    down: migration_20261019_022500_luixtiter.down,
    name: '20261019_022500_luixtiter',
  },
  {
    up: migration_20261020_092846_azania_maps.up,
    down: migration_20261020_092846_azania_maps.down,
    name: '20261020_092846_azania_maps',
  },
  {
    up: migration_20261020_140712_map_polish.up,
    down: migration_20261020_140712_map_polish.down,
    name: '20261020_140712_map_polish',
  },
  {
    up: migration_20261021_043939_server_sites.up,
    down: migration_20261021_043939_server_sites.down,
    name: '20261021_043939_server_sites',
  },
  {
    up: migration_20261023_030000_azania_nation.up,
    down: migration_20261023_030000_azania_nation.down,
    name: '20261023_030000_azania_nation',
  },
  {
    up: migration_20261023_063403_diplomacy.up,
    down: migration_20261023_063403_diplomacy.down,
    name: '20261023_063403_diplomacy',
  },
  {
    up: migration_20261028_054308_outposts.up,
    down: migration_20261028_054308_outposts.down,
    name: '20261028_054308_outposts',
  },
  {
    up: migration_20261028_134537_siege_alerts.up,
    down: migration_20261028_134537_siege_alerts.down,
    name: '20261028_134537_siege_alerts',
  },
  {
    up: migration_20261028_141151_siege_sessions.up,
    down: migration_20261028_141151_siege_sessions.down,
    name: '20261028_141151_siege_sessions',
  },
  {
    up: migration_20261028_143909_siege_sessions_utc.up,
    down: migration_20261028_143909_siege_sessions_utc.down,
    name: '20261028_143909_siege_sessions_utc',
  },
  {
    up: migration_20261028_235257_town_religion.up,
    down: migration_20261028_235257_town_religion.down,
    name: '20261028_235257_town_religion',
  },
  {
    up: migration_20261029_102339_map_snapshot.up,
    down: migration_20261029_102339_map_snapshot.down,
    name: '20261029_102339_map_snapshot',
  },
  {
    up: migration_20261029_123043_diplomacy_allies.up,
    down: migration_20261029_123043_diplomacy_allies.down,
    name: '20261029_123043_diplomacy_allies',
  },
  {
    up: migration_20261029_155746_draft_links.up,
    down: migration_20261029_155746_draft_links.down,
    name: '20261029_155746_draft_links',
  },
  {
    up: migration_20261029_232807_lists.up,
    down: migration_20261029_232807_lists.down,
    name: '20261029_232807_lists',
  },
  {
    up: migration_20261030_090000_severe_sanction_list.up,
    down: migration_20261030_090000_severe_sanction_list.down,
    name: '20261030_090000_severe_sanction_list',
  },
  {
    up: migration_20261031_231112_battles_presence.up,
    down: migration_20261031_231112_battles_presence.down,
    name: '20261031_231112_battles_presence',
  },
  {
    up: migration_20261101_051659_battles_respawns.up,
    down: migration_20261101_051659_battles_respawns.down,
    name: '20261101_051659_battles_respawns',
  },
  {
    up: migration_20261101_113822_alliances.up,
    down: migration_20261101_113822_alliances.down,
    name: '20261101_113822_alliances',
  },
  {
    up: migration_20261101_131717_battles_analysis.up,
    down: migration_20261101_131717_battles_analysis.down,
    name: '20261101_131717_battles_analysis',
  },
  {
    up: migration_20261102_090000_clayton_leaves_ia.up,
    down: migration_20261102_090000_clayton_leaves_ia.down,
    name: '20261102_090000_clayton_leaves_ia',
  },
  {
    up: migration_20261102_100000_update_boxes.up,
    down: migration_20261102_100000_update_boxes.down,
    name: '20261102_100000_update_boxes',
  },
  {
    up: migration_20261104_135608_guest_role.up,
    down: migration_20261104_135608_guest_role.down,
    name: '20261104_135608_guest_role',
  },
  {
    up: migration_20261104_142338_airmail_style.up,
    down: migration_20261104_142338_airmail_style.down,
    name: '20261104_142338_airmail_style',
  },
  {
    up: migration_20261104_142400_guest_column.up,
    down: migration_20261104_142400_guest_column.down,
    name: '20261104_142400_guest_column',
  },
  {
    up: migration_20261104_150000_road_junctions.up,
    down: migration_20261104_150000_road_junctions.down,
    name: '20261104_150000_road_junctions',
  },
  {
    up: migration_20261104_233645_road_lanes.up,
    down: migration_20261104_233645_road_lanes.down,
    name: '20261104_233645_road_lanes',
  },
  {
    up: migration_20261105_120000_merge_hauptallee.up,
    down: migration_20261105_120000_merge_hauptallee.down,
    name: '20261105_120000_merge_hauptallee',
  },
  {
    up: migration_20261203_002520_cartography_ranks.up,
    down: migration_20261203_002520_cartography_ranks.down,
    name: '20261203_002520_cartography_ranks',
  },
  {
    up: migration_20261203_004322_place_photos.up,
    down: migration_20261203_004322_place_photos.down,
    name: '20261203_004322_place_photos',
  },
  {
    up: migration_20261203_013602_town_photos.up,
    down: migration_20261203_013602_town_photos.down,
    name: '20261203_013602_town_photos',
  },
  {
    up: migration_20261203_162142_place_area_colour.up,
    down: migration_20261203_162142_place_area_colour.down,
    name: '20261203_162142_place_area_colour',
  },
  {
    up: migration_20261203_162937_abroad_photos.up,
    down: migration_20261203_162937_abroad_photos.down,
    name: '20261203_162937_abroad_photos',
  },
  {
    up: migration_20261203_164849_join_area_colour_and_abroad_photos.up,
    down: migration_20261203_164849_join_area_colour_and_abroad_photos.down,
    name: '20261203_164849_join_area_colour_and_abroad_photos',
  },
  {
    up: migration_20261208_120000_pesimkos_initiator.up,
    down: migration_20261208_120000_pesimkos_initiator.down,
    name: '20261208_120000_pesimkos_initiator',
  },
  {
    up: migration_20261222_134413_bedrock_name.up,
    down: migration_20261222_134413_bedrock_name.down,
    name: '20261222_134413_bedrock_name',
  },
  {
    up: migration_20261222_150000_bedrock_names_moved.up,
    down: migration_20261222_150000_bedrock_names_moved.down,
    name: '20261222_150000_bedrock_names_moved',
  },
  {
    up: migration_20261222_180246_underground_design.up,
    down: migration_20261222_180246_underground_design.down,
    name: '20261222_180246_underground_design',
  },
  {
    up: migration_20261222_194513_govsec.up,
    down: migration_20261222_194513_govsec.down,
    name: '20261222_194513_govsec',
  },
  {
    up: migration_20261222_204320_neutral_maps.up,
    down: migration_20261222_204320_neutral_maps.down,
    name: '20261222_204320_neutral_maps',
  },
  {
    up: migration_20261222_213000_off_switch.up,
    down: migration_20261222_213000_off_switch.down,
    name: '20261222_213000_off_switch',
  },
  {
    up: migration_20261222_214453_govsec_director.up,
    down: migration_20261222_214453_govsec_director.down,
    name: '20261222_214453_govsec_director',
  },
  {
    up: migration_20261222_220739_accounts_for_all.up,
    down: migration_20261222_220739_accounts_for_all.down,
    name: '20261222_220739_accounts_for_all',
  },
  {
    up: migration_20261222_232344_owner_outside.up,
    down: migration_20261222_232344_owner_outside.down,
    name: '20261222_232344_owner_outside',
  },
  {
    up: migration_20261222_235000_emperor.up,
    down: migration_20261222_235000_emperor.down,
    name: '20261222_235000_emperor',
  },
  {
    up: migration_20261223_003000_no_harbour.up,
    down: migration_20261223_003000_no_harbour.down,
    name: '20261223_003000_no_harbour',
  },
  {
    up: migration_20261223_020000_gazette_numbers.up,
    down: migration_20261223_020000_gazette_numbers.down,
    name: '20261223_020000_gazette_numbers',
  },
  {
    up: migration_20261223_030000_about_in_character.up,
    down: migration_20261223_030000_about_in_character.down,
    name: '20261223_030000_about_in_character',
  },
  {
    up: migration_20261223_133533_town_descriptions.up,
    down: migration_20261223_133533_town_descriptions.down,
    name: '20261223_133533_town_descriptions',
  },
  {
    up: migration_20261223_142007_azeegle_news.up,
    down: migration_20261223_142007_azeegle_news.down,
    name: '20261223_142007_azeegle_news',
  },
  {
    up: migration_20261223_142100_open_azeegle_news.up,
    down: migration_20261223_142100_open_azeegle_news.down,
    name: '20261223_142100_open_azeegle_news',
  },
  {
    up: migration_20261223_151021_invite_names.up,
    down: migration_20261223_151021_invite_names.down,
    name: '20261223_151021_invite_names',
  },
  {
    up: migration_20261223_152000_accounts_by_name.up,
    down: migration_20261223_152000_accounts_by_name.down,
    name: '20261223_152000_accounts_by_name',
  },
  {
    up: migration_20261223_152555_player_claims.up,
    down: migration_20261223_152555_player_claims.down,
    name: '20261223_152555_player_claims',
  },
  {
    up: migration_20261223_201310_azeegle_business.up,
    down: migration_20261223_201310_azeegle_business.down,
    name: '20261223_201310_azeegle_business',
  },
  {
    up: migration_20261223_201400_azeegle_first.up,
    down: migration_20261223_201400_azeegle_first.down,
    name: '20261223_201400_azeegle_first',
  },
  {
    up: migration_20261223_210108_open_register_and_press.up,
    down: migration_20261223_210108_open_register_and_press.down,
    name: '20261223_210108_open_register_and_press',
  },
  {
    up: migration_20261223_210300_azeegle_holding.up,
    down: migration_20261223_210300_azeegle_holding.down,
    name: '20261223_210300_azeegle_holding',
  },
  {
    up: migration_20261223_210400_press_answers_for_itself.up,
    down: migration_20261223_210400_press_answers_for_itself.down,
    name: '20261223_210400_press_answers_for_itself',
  },
  {
    up: migration_20261223_231322_paper_owner.up,
    down: migration_20261223_231322_paper_owner.down,
    name: '20261223_231322_paper_owner',
  },
  {
    up: migration_20261224_160840_company_owners.up,
    down: migration_20261224_160840_company_owners.down,
    name: '20261224_160840_company_owners',
  },
  {
    up: migration_20261229_193000_year_in_review_draft.up,
    down: migration_20261229_193000_year_in_review_draft.down,
    name: '20261229_193000_year_in_review_draft',
  },
  {
    up: migration_20261229_194423_place_reviews.up,
    down: migration_20261229_194423_place_reviews.down,
    name: '20261229_194423_place_reviews',
  },
  {
    up: migration_20261229_200000_drop_year_in_review.up,
    down: migration_20261229_200000_drop_year_in_review.down,
    name: '20261229_200000_drop_year_in_review',
  },
  {
    up: migration_20261229_201417_under_construction.up,
    down: migration_20261229_201417_under_construction.down,
    name: '20261229_201417_under_construction',
  },
  {
    up: migration_20261229_201418_places_being_built.up,
    down: migration_20261229_201418_places_being_built.down,
    name: '20261229_201418_places_being_built',
  },
  {
    up: migration_20261229_203328_azeegle_pass.up,
    down: migration_20261229_203328_azeegle_pass.down,
    name: '20261229_203328_azeegle_pass',
  },
  {
    up: migration_20261229_213000_one_oranje.up,
    down: migration_20261229_213000_one_oranje.down,
    name: '20261229_213000_one_oranje',
  },
  {
    up: migration_20261229_225451_visits_and_answers.up,
    down: migration_20261229_225451_visits_and_answers.down,
    name: '20261229_225451_visits_and_answers',
  },
  {
    up: migration_20261229_230215_stamp_books.up,
    down: migration_20261229_230215_stamp_books.down,
    name: '20261229_230215_stamp_books',
  },
  {
    up: migration_20261230_114500_books_are_made.up,
    down: migration_20261230_114500_books_are_made.down,
    name: '20261230_114500_books_are_made',
  },
  {
    up: migration_20261230_120000_own_books.up,
    down: migration_20261230_120000_own_books.down,
    name: '20261230_120000_own_books'
  },
];
