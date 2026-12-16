#!/usr/bin/env python3
"""
Deterministic Xcode project (.xcodeproj) generator for Aether iOS:
Targets:
  1. Aether (iOS Universal App, iOS 17.0+, SwiftUI + Metal + MapKit + SceneKit + Swift Charts)
  2. AetherWidgetExtension (WidgetKit Home & Lock Screen Extension, embedded in Aether.app)
  3. AetherTests (XCTest Unit Test bundle hosted by Aether.app)
"""

import hashlib
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ_DIR = ROOT / "Aether.xcodeproj"
SCHEMES_DIR = PROJ_DIR / "xcshareddata" / "xcschemes"


def uid(seed: str) -> str:
    return hashlib.sha1(seed.encode("utf-8")).hexdigest()[:24].upper()


def collect_files(base: Path, exts: tuple[str, ...]) -> list[Path]:
    out = []
    for p in sorted(base.rglob("*")):
        if p.is_file() and p.suffix in exts:
            out.append(p.relative_to(ROOT))
    return out


def main():
    PROJ_DIR.mkdir(parents=True, exist_ok=True)
    SCHEMES_DIR.mkdir(parents=True, exist_ok=True)

    app_swift = collect_files(ROOT / "Aether", (".swift",))
    app_metal = collect_files(ROOT / "Aether", (".metal",))
    widget_swift = collect_files(ROOT / "AetherWidget", (".swift",))
    # Share WidgetSnapshot.swift with AetherWidgetExtension
    shared_snapshot = Path("Aether/Models/WidgetSnapshot.swift")
    test_swift = collect_files(ROOT / "AetherTests", (".swift",))

    assets_path = Path("Aether/Resources/Assets.xcassets")
    app_plist = Path("Aether/Info.plist")
    app_entitlements = Path("Aether/Aether.entitlements")
    widget_plist = Path("AetherWidget/Info.plist")
    widget_entitlements = Path("AetherWidget/AetherWidget.entitlements")

    # Unique IDs for targets & structural objects
    id_project = uid("project:Aether")
    id_root_group = uid("group:root")
    id_products_group = uid("group:Products")
    id_app_group = uid("group:Aether")
    id_widget_group = uid("group:AetherWidget")
    id_tests_group = uid("group:AetherTests")

    id_app_product = uid("product:Aether.app")
    id_widget_product = uid("product:AetherWidgetExtension.appex")
    id_tests_product = uid("product:AetherTests.xctest")

    id_app_target = uid("target:Aether")
    id_widget_target = uid("target:AetherWidgetExtension")
    id_tests_target = uid("target:AetherTests")

    id_app_sources = uid("phase:app:sources")
    id_app_frameworks = uid("phase:app:frameworks")
    id_app_resources = uid("phase:app:resources")
    id_app_embed_ext = uid("phase:app:embed_ext")

    id_widget_sources = uid("phase:widget:sources")
    id_widget_frameworks = uid("phase:widget:frameworks")
    id_widget_resources = uid("phase:widget:resources")

    id_tests_sources = uid("phase:tests:sources")
    id_tests_frameworks = uid("phase:tests:frameworks")
    id_tests_resources = uid("phase:tests:resources")

    id_dep_widget_proxy = uid("proxy:widget")
    id_dep_widget = uid("dep:widget")
    id_dep_app_proxy = uid("proxy:app")
    id_dep_app = uid("dep:app")

    id_proj_cfg_list = uid("cfglist:project")
    id_proj_debug = uid("cfg:project:debug")
    id_proj_release = uid("cfg:project:release")

    id_app_cfg_list = uid("cfglist:app")
    id_app_debug = uid("cfg:app:debug")
    id_app_release = uid("cfg:app:release")

    id_widget_cfg_list = uid("cfglist:widget")
    id_widget_debug = uid("cfg:widget:debug")
    id_widget_release = uid("cfg:widget:release")

    id_tests_cfg_list = uid("cfglist:tests")
    id_tests_debug = uid("cfg:tests:debug")
    id_tests_release = uid("cfg:tests:release")

    file_refs: dict[Path, str] = {}
    build_files: list[str] = []

    def add_file_ref(rel: Path, explicit_type: str | None = None) -> str:
        if rel not in file_refs:
            file_refs[rel] = uid(f"fileref:{rel.as_posix()}")
        return file_refs[rel]

    def file_type(rel: Path) -> str:
        if rel.suffix == ".swift":
            return "sourcecode.swift"
        if rel.suffix == ".metal":
            return "sourcecode.metal"
        if rel.suffix == ".xcassets":
            return "folder.assetcatalog"
        if rel.suffix == ".plist":
            return "text.plist.xml"
        if rel.suffix == ".entitlements":
            return "text.plist.entitlements"
        return "text"

    app_source_bf_ids = []
    for p in app_swift + app_metal:
        fr = add_file_ref(p)
        bf = uid(f"bf:app:{p.as_posix()}")
        build_files.append(f"\t\t{bf} /* {p.name} in Sources */ = {{isa = PBXBuildFile; fileRef = {fr} /* {p.name} */; }};")
        app_source_bf_ids.append((bf, p.name))

    assets_fr = add_file_ref(assets_path)
    assets_bf = uid("bf:app:Assets.xcassets")
    build_files.append(f"\t\t{assets_bf} /* Assets.xcassets in Resources */ = {{isa = PBXBuildFile; fileRef = {assets_fr} /* Assets.xcassets */; }};")

    add_file_ref(app_plist)
    add_file_ref(app_entitlements)
    add_file_ref(widget_plist)
    add_file_ref(widget_entitlements)

    widget_source_bf_ids = []
    for p in widget_swift + [shared_snapshot]:
        fr = add_file_ref(p)
        bf = uid(f"bf:widget:{p.as_posix()}")
        build_files.append(f"\t\t{bf} /* {p.name} in Sources */ = {{isa = PBXBuildFile; fileRef = {fr} /* {p.name} */; }};")
        widget_source_bf_ids.append((bf, p.name))

    test_source_bf_ids = []
    for p in test_swift:
        fr = add_file_ref(p)
        bf = uid(f"bf:tests:{p.as_posix()}")
        build_files.append(f"\t\t{bf} /* {p.name} in Sources */ = {{isa = PBXBuildFile; fileRef = {fr} /* {p.name} */; }};")
        test_source_bf_ids.append((bf, p.name))

    embed_widget_bf = uid("bf:embed:AetherWidgetExtension.appex")
    build_files.append(
        f"\t\t{embed_widget_bf} /* AetherWidgetExtension.appex in Embed Foundation Extensions */ = "
        f"{{isa = PBXBuildFile; fileRef = {id_widget_product} /* AetherWidgetExtension.appex */; settings = {{ATTRIBUTES = (RemoveHeadersOnCopy, ); }}; }};"
    )

    # Render PBXFileReference lines
    fileref_lines = [
        f"\t\t{id_app_product} /* Aether.app */ = {{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = Aether.app; sourceTree = BUILT_PRODUCTS_DIR; }};",
        f"\t\t{id_widget_product} /* AetherWidgetExtension.appex */ = {{isa = PBXFileReference; explicitFileType = \"wrapper.app-extension\"; includeInIndex = 0; path = AetherWidgetExtension.appex; sourceTree = BUILT_PRODUCTS_DIR; }};",
        f"\t\t{id_tests_product} /* AetherTests.xctest */ = {{isa = PBXFileReference; explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = AetherTests.xctest; sourceTree = BUILT_PRODUCTS_DIR; }};",
    ]
    for rel, fid in sorted(file_refs.items(), key=lambda x: x[0].as_posix()):
        ft = file_type(rel)
        fileref_lines.append(
            f"\t\t{fid} /* {rel.name} */ = {{isa = PBXFileReference; lastKnownFileType = {ft}; name = \"{rel.name}\"; path = \"{rel.as_posix()}\"; sourceTree = \"<group>\"; }};"
        )

    app_group_children = [file_refs[p] for p in app_swift + app_metal + [assets_path, app_plist, app_entitlements]]
    widget_group_children = [file_refs[p] for p in widget_swift + [widget_plist, widget_entitlements]]
    tests_group_children = [file_refs[p] for p in test_swift]

    def fmt_list(ids: list[str]) -> str:
        return "\n".join(f"\t\t\t\t{i}," for i in ids)

    pbxproj = f"""// !$*UTF8*$!
{{
\tarchiveVersion = 1;
\tclasses = {{
\t}};
\tobjectVersion = 56;
\tobjects = {{

/* Begin PBXBuildFile section */
{chr(10).join(build_files)}
/* End PBXBuildFile section */

/* Begin PBXContainerItemProxy section */
\t\t{id_dep_widget_proxy} /* PBXContainerItemProxy */ = {{
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = {id_project} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = {id_widget_target};
\t\t\tremoteInfo = AetherWidgetExtension;
\t\t}};
\t\t{id_dep_app_proxy} /* PBXContainerItemProxy */ = {{
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = {id_project} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = {id_app_target};
\t\t\tremoteInfo = Aether;
\t\t}};
/* End PBXContainerItemProxy section */

/* Begin PBXCopyFilesBuildPhase section */
\t\t{id_app_embed_ext} /* Embed Foundation Extensions */ = {{
\t\t\tisa = PBXCopyFilesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tdstPath = "";
\t\t\tdstSubfolderSpec = 13;
\t\t\tfiles = (
\t\t\t\t{embed_widget_bf} /* AetherWidgetExtension.appex in Embed Foundation Extensions */,
\t\t\t);
\t\t\tname = "Embed Foundation Extensions";
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
/* End PBXCopyFilesBuildPhase section */

/* Begin PBXFileReference section */
{chr(10).join(fileref_lines)}
/* End PBXFileReference section */

/* Begin PBXFrameworksBuildPhase section */
\t\t{id_app_frameworks} /* Frameworks */ = {{
\t\t\tisa = PBXFrameworksBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = ();
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_widget_frameworks} /* Frameworks */ = {{
\t\t\tisa = PBXFrameworksBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = ();
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_tests_frameworks} /* Frameworks */ = {{
\t\t\tisa = PBXFrameworksBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = ();
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
/* End PBXFrameworksBuildPhase section */

/* Begin PBXGroup section */
\t\t{id_root_group} = {{
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
\t\t\t\t{id_app_group} /* Aether */,
\t\t\t\t{id_widget_group} /* AetherWidget */,
\t\t\t\t{id_tests_group} /* AetherTests */,
\t\t\t\t{id_products_group} /* Products */,
\t\t\t);
\t\t\tsourceTree = "<group>";
\t\t}};
\t\t{id_products_group} /* Products */ = {{
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
\t\t\t\t{id_app_product} /* Aether.app */,
\t\t\t\t{id_widget_product} /* AetherWidgetExtension.appex */,
\t\t\t\t{id_tests_product} /* AetherTests.xctest */,
\t\t\t);
\t\t\tname = Products;
\t\t\tsourceTree = "<group>";
\t\t}};
\t\t{id_app_group} /* Aether */ = {{
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
{fmt_list(app_group_children)}
\t\t\t);
\t\t\tname = Aether;
\t\t\tsourceTree = "<group>";
\t\t}};
\t\t{id_widget_group} /* AetherWidget */ = {{
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
{fmt_list(widget_group_children)}
\t\t\t);
\t\t\tname = AetherWidget;
\t\t\tsourceTree = "<group>";
\t\t}};
\t\t{id_tests_group} /* AetherTests */ = {{
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
{fmt_list(tests_group_children)}
\t\t\t);
\t\t\tname = AetherTests;
\t\t\tsourceTree = "<group>";
\t\t}};
/* End PBXGroup section */

/* Begin PBXNativeTarget section */
\t\t{id_app_target} /* Aether */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {id_app_cfg_list};
\t\t\tbuildPhases = (
\t\t\t\t{id_app_sources} /* Sources */,
\t\t\t\t{id_app_frameworks} /* Frameworks */,
\t\t\t\t{id_app_resources} /* Resources */,
\t\t\t\t{id_app_embed_ext} /* Embed Foundation Extensions */,
\t\t\t);
\t\t\tbuildRules = ();
\t\t\tdependencies = (
\t\t\t\t{id_dep_widget} /* PBXTargetDependency */,
\t\t\t);
\t\t\tname = Aether;
\t\t\tproductName = Aether;
\t\t\tproductReference = {id_app_product} /* Aether.app */;
\t\t\tproductType = "com.apple.product-type.application";
\t\t}};
\t\t{id_widget_target} /* AetherWidgetExtension */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {id_widget_cfg_list};
\t\t\tbuildPhases = (
\t\t\t\t{id_widget_sources} /* Sources */,
\t\t\t\t{id_widget_frameworks} /* Frameworks */,
\t\t\t\t{id_widget_resources} /* Resources */,
\t\t\t);
\t\t\tbuildRules = ();
\t\t\tdependencies = ();
\t\t\tname = AetherWidgetExtension;
\t\t\tproductName = AetherWidgetExtension;
\t\t\tproductReference = {id_widget_product} /* AetherWidgetExtension.appex */;
\t\t\tproductType = "com.apple.product-type.app-extension";
\t\t}};
\t\t{id_tests_target} /* AetherTests */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {id_tests_cfg_list};
\t\t\tbuildPhases = (
\t\t\t\t{id_tests_sources} /* Sources */,
\t\t\t\t{id_tests_frameworks} /* Frameworks */,
\t\t\t\t{id_tests_resources} /* Resources */,
\t\t\t);
\t\t\tbuildRules = ();
\t\t\tdependencies = (
\t\t\t\t{id_dep_app} /* PBXTargetDependency */,
\t\t\t);
\t\t\tname = AetherTests;
\t\t\tproductName = AetherTests;
\t\t\tproductReference = {id_tests_product} /* AetherTests.xctest */;
\t\t\tproductType = "com.apple.product-type.bundle.unit-test";
\t\t}};
/* End PBXNativeTarget section */

/* Begin PBXProject section */
\t\t{id_project} /* Project object */ = {{
\t\t\tisa = PBXProject;
\t\t\tattributes = {{
\t\t\t\tBuildIndependentTargetsInParallel = 1;
\t\t\t\tLastSwiftUpdateCheck = 1600;
\t\t\t\tLastUpgradeCheck = 1600;
\t\t\t\tTargetAttributes = {{
\t\t\t\t\t{id_app_target} = {{ CreatedOnToolsVersion = 16.0; }};
\t\t\t\t\t{id_widget_target} = {{ CreatedOnToolsVersion = 16.0; }};
\t\t\t\t\t{id_tests_target} = {{ CreatedOnToolsVersion = 16.0; TestTargetID = {id_app_target}; }};
\t\t\t\t}};
\t\t\t}};
\t\t\tbuildConfigurationList = {id_proj_cfg_list};
\t\t\tcompatibilityVersion = "Xcode 14.0";
\t\t\tdevelopmentRegion = zh_CN;
\t\t\thasScannedForEncodings = 0;
\t\t\tknownRegions = (zh_CN, en, Base);
\t\t\tmainGroup = {id_root_group};
\t\t\tproductRefGroup = {id_products_group};
\t\t\tprojectDirPath = "";
\t\t\tprojectRoot = "";
\t\t\ttargets = (
\t\t\t\t{id_app_target} /* Aether */,
\t\t\t\t{id_widget_target} /* AetherWidgetExtension */,
\t\t\t\t{id_tests_target} /* AetherTests */,
\t\t\t);
\t\t}};
/* End PBXProject section */

/* Begin PBXResourcesBuildPhase section */
\t\t{id_app_resources} /* Resources */ = {{
\t\t\tisa = PBXResourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
\t\t\t\t{assets_bf} /* Assets.xcassets in Resources */,
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_widget_resources} /* Resources */ = {{
\t\t\tisa = PBXResourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = ();
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_tests_resources} /* Resources */ = {{
\t\t\tisa = PBXResourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = ();
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
/* End PBXResourcesBuildPhase section */

/* Begin PBXSourcesBuildPhase section */
\t\t{id_app_sources} /* Sources */ = {{
\t\t\tisa = PBXSourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
{fmt_list([b for b, _ in app_source_bf_ids])}
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_widget_sources} /* Sources */ = {{
\t\t\tisa = PBXSourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
{fmt_list([b for b, _ in widget_source_bf_ids])}
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
\t\t{id_tests_sources} /* Sources */ = {{
\t\t\tisa = PBXSourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
{fmt_list([b for b, _ in test_source_bf_ids])}
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
/* End PBXSourcesBuildPhase section */

/* Begin PBXTargetDependency section */
\t\t{id_dep_widget} /* PBXTargetDependency */ = {{
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = {id_widget_target} /* AetherWidgetExtension */;
\t\t\ttargetProxy = {id_dep_widget_proxy} /* PBXContainerItemProxy */;
\t\t}};
\t\t{id_dep_app} /* PBXTargetDependency */ = {{
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = {id_app_target} /* Aether */;
\t\t\ttargetProxy = {id_dep_app_proxy} /* PBXContainerItemProxy */;
\t\t}};
/* End PBXTargetDependency section */

/* Begin XCBuildConfiguration section */
\t\t{id_proj_debug} /* Debug */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tALWAYS_SEARCH_USER_PATHS = NO;
\t\t\t\tCLANG_ENABLE_MODULES = YES;
\t\t\t\tCLANG_ENABLE_OBJC_ARC = YES;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tENABLE_TESTABILITY = YES;
\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 17.0;
\t\t\t\tMTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
\t\t\t\tONLY_ACTIVE_ARCH = YES;
\t\t\t\tSDKROOT = iphoneos;
\t\t\t\tSWIFT_OPTIMIZATION_LEVEL = "-Onone";
\t\t\t\tSWIFT_VERSION = 5.0;
\t\t\t\tTARGETED_DEVICE_FAMILY = "1,2";
\t\t\t}};
\t\t\tname = Debug;
\t\t}};
\t\t{id_proj_release} /* Release */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tALWAYS_SEARCH_USER_PATHS = NO;
\t\t\t\tCLANG_ENABLE_MODULES = YES;
\t\t\t\tCLANG_ENABLE_OBJC_ARC = YES;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 17.0;
\t\t\t\tSDKROOT = iphoneos;
\t\t\t\tSWIFT_COMPILATION_MODE = wholemodule;
\t\t\t\tSWIFT_VERSION = 5.0;
\t\t\t\tTARGETED_DEVICE_FAMILY = "1,2";
\t\t\t}};
\t\t\tname = Release;
\t\t}};
\t\t{id_app_debug} /* Debug */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
\t\t\t\tASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
\t\t\t\tCODE_SIGN_ENTITLEMENTS = Aether/Aether.entitlements;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tINFOPLIST_FILE = Aether/Info.plist;
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks");
\t\t\t\tMARKETING_VERSION = 1.0.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSWIFT_EMIT_LOC_STRINGS = YES;
\t\t\t}};
\t\t\tname = Debug;
\t\t}};
\t\t{id_app_release} /* Release */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
\t\t\t\tASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
\t\t\t\tCODE_SIGN_ENTITLEMENTS = Aether/Aether.entitlements;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tINFOPLIST_FILE = Aether/Info.plist;
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks");
\t\t\t\tMARKETING_VERSION = 1.0.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSWIFT_EMIT_LOC_STRINGS = YES;
\t\t\t}};
\t\t\tname = Release;
\t\t}};
\t\t{id_widget_debug} /* Debug */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tCODE_SIGN_ENTITLEMENTS = AetherWidget/AetherWidget.entitlements;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tINFOPLIST_FILE = AetherWidget/Info.plist;
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks");
\t\t\t\tMARKETING_VERSION = 1.0.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather.widget;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSKIP_INSTALL = YES;
\t\t\t\tSWIFT_EMIT_LOC_STRINGS = YES;
\t\t\t}};
\t\t\tname = Debug;
\t\t}};
\t\t{id_widget_release} /* Release */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tCODE_SIGN_ENTITLEMENTS = AetherWidget/AetherWidget.entitlements;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tINFOPLIST_FILE = AetherWidget/Info.plist;
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks");
\t\t\t\tMARKETING_VERSION = 1.0.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather.widget;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSKIP_INSTALL = YES;
\t\t\t\tSWIFT_EMIT_LOC_STRINGS = YES;
\t\t\t}};
\t\t\tname = Release;
\t\t}};
\t\t{id_tests_debug} /* Debug */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tBUNDLE_LOADER = "$(TEST_HOST)";
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tGENERATE_INFOPLIST_FILE = YES;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather.tests;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tTEST_HOST = "$(BUILT_PRODUCTS_DIR)/Aether.app/$(BUNDLE_EXECUTABLE_FOLDER_PATH)/Aether";
\t\t\t}};
\t\t\tname = Debug;
\t\t}};
\t\t{id_tests_release} /* Release */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
\t\t\t\tBUNDLE_LOADER = "$(TEST_HOST)";
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tGENERATE_INFOPLIST_FILE = YES;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.aether.weather.tests;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tTEST_HOST = "$(BUILT_PRODUCTS_DIR)/Aether.app/$(BUNDLE_EXECUTABLE_FOLDER_PATH)/Aether";
\t\t\t}};
\t\t\tname = Release;
\t\t}};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
\t\t{id_proj_cfg_list} = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = ({id_proj_debug}, {id_proj_release});
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
\t\t{id_app_cfg_list} = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = ({id_app_debug}, {id_app_release});
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
\t\t{id_widget_cfg_list} = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = ({id_widget_debug}, {id_widget_release});
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
\t\t{id_tests_cfg_list} = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = ({id_tests_debug}, {id_tests_release});
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
/* End XCConfigurationList section */
\t}};
\trootObject = {id_project} /* Project object */;
}}
"""

    (PROJ_DIR / "project.pbxproj").write_text(pbxproj, encoding="utf-8")

    # Write shared Aether.xcscheme so `xcodebuild -scheme Aether test/build` works out of the box
    scheme_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion = "1600" version = "1.7">
   <BuildAction parallelizeBuildables = "YES" buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting = "YES" buildForRunning = "YES" buildForProfiling = "YES" buildForArchiving = "YES" buildForAnalyzing = "YES">
            <BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{id_app_target}" BuildableName = "Aether.app" BlueprintName = "Aether" ReferencedContainer = "container:Aether.xcodeproj"/>
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv = "YES">
      <Testables>
         <TestableReference skipped = "NO">
            <BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{id_tests_target}" BuildableName = "AetherTests.xctest" BlueprintName = "AetherTests" ReferencedContainer = "container:Aether.xcodeproj"/>
         </TestableReference>
      </Testables>
   </TestAction>
   <LaunchAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle = "0" useCustomWorkingDirectory = "NO" ignoresPersistentStateOnLaunch = "NO" debugDocumentVersioning = "YES" debugServiceExtension = "internal" allowLocationSimulation = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         <BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{id_app_target}" BuildableName = "Aether.app" BlueprintName = "Aether" ReferencedContainer = "container:Aether.xcodeproj"/>
      </BuildableProductRunnable>
   </LaunchAction>
</Scheme>
"""
    (SCHEMES_DIR / "Aether.xcscheme").write_text(scheme_xml, encoding="utf-8")
    print(f"Generated {PROJ_DIR / 'project.pbxproj'} ({len(app_swift)} app swift, {len(app_metal)} metal, {len(widget_swift)} widget swift, {len(test_swift)} test swift)")


if __name__ == "__main__":
    main()
